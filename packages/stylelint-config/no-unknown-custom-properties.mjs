// Browsers don't report a var() whose custom property is never defined: they
// use its fallback or drop the declaration. This rule reports them, including
// those with a fallback, which csstools/value-no-unknown-custom-properties
// skips.
import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import valueParser from 'postcss-value-parser';
import stylelint from 'stylelint';

const {
  createPlugin,
  utils: { report, ruleMessages, validateOptions },
} = stylelint;

const ruleName = 'deephaven/no-unknown-custom-properties';

const messages = ruleMessages(ruleName, {
  rejected: property => `Unexpected unknown custom property "${property}"`,
});

// Globs relative to the working directory. A property is known if the
// project's stylesheets declare or register it, its scripts set it (inline
// styles), or an installed package's stylesheets declare or read it. Spectrum
// reads override properties such as --spectrum-tag-height without declaring
// them.
const PROJECT_STYLES = '**/*.css';
const PROJECT_SCRIPTS = '**/*.{js,jsx,ts,tsx}';
const PACKAGE_STYLES = [
  'node_modules/@deephaven/*/{dist,styles}/**/*.css',
  'node_modules/@adobe/react-spectrum/dist/**/*.css',
];
const PROJECT_EXCLUDE = new Set(['node_modules', 'dist', 'build']);

// `'--name': value` in a style object, or `setProperty('--name', value)`
const SCRIPT_PATTERN = /['"](--[\w-]+)['"]\s*:|setProperty\(\s*['"](--[\w-]+)/g;

// Long enough to share the definitions across the files of one lint run,
// short enough that watch mode and editors see changes to other files
const CACHE_TTL_MS = 5000;
const definitionCache = new Map();

function isProjectExcluded(file) {
  const name = path.basename(file);
  return PROJECT_EXCLUDE.has(name) || name.startsWith('.');
}

// Workspace packages are symlinked into node_modules. Their source is
// already a project file, and their dist may be stale.
function isWorkspacePackage(file) {
  const [, scope, name] = file.split(path.sep);
  return (
    name != null &&
    fs.lstatSync(path.join('node_modules', scope, name)).isSymbolicLink()
  );
}

/**
 * @param {string} value A declaration value
 * @returns {import('postcss-value-parser').WordNode[]} The property name of
 * each var() in the value, including those in fallbacks
 */
function getVarNames(value) {
  const names = [];
  valueParser(value).walk(node => {
    if (node.type === 'function' && node.value.toLowerCase() === 'var') {
      const [name] = node.nodes;
      if (name?.type === 'word' && name.value.startsWith('--')) {
        names.push(name);
      }
    }
  });
  return names;
}

function addDefinitions(root, definitions, includeReads = false) {
  root.walkDecls(decl => {
    if (decl.prop.startsWith('--')) {
      definitions.add(decl.prop);
    }
    if (includeReads) {
      getVarNames(decl.value).forEach(name => definitions.add(name.value));
    }
  });
  root.walkAtRules('property', atRule => {
    definitions.add(atRule.params.trim());
  });
}

function addStylesheets(files, definitions, includeReads = false) {
  files.forEach(file => {
    const root = postcss.parse(fs.readFileSync(file, 'utf8'), { from: file });
    addDefinitions(root, definitions, includeReads);
  });
}

function getDefinitions(importFrom) {
  const cacheKey = JSON.stringify([process.cwd(), importFrom]);
  const cached = definitionCache.get(cacheKey);
  if (cached != null && Date.now() - cached.time < CACHE_TTL_MS) {
    return cached.definitions;
  }
  const definitions = new Set();
  const exclude = isProjectExcluded;
  addStylesheets(fs.globSync(PROJECT_STYLES, { exclude }), definitions);
  fs.globSync(PROJECT_SCRIPTS, { exclude }).forEach(file => {
    const source = fs.readFileSync(file, 'utf8');
    Array.from(source.matchAll(SCRIPT_PATTERN), ([, key, property]) =>
      definitions.add(key ?? property)
    );
  });
  addStylesheets(
    fs.globSync(PACKAGE_STYLES, { exclude: isWorkspacePackage }),
    definitions,
    true
  );
  addStylesheets(fs.globSync(importFrom), definitions);
  definitionCache.set(cacheKey, { time: Date.now(), definitions });
  return definitions;
}

const isString = value => typeof value === 'string';

/** @type {import('stylelint').Rule} */
const rule = (primary, secondaryOptions) => (root, result) => {
  if (
    !validateOptions(
      result,
      ruleName,
      { actual: primary, possible: [true] },
      {
        actual: secondaryOptions,
        possible: { importFrom: [isString], ignore: [isString] },
        optional: true,
      }
    )
  ) {
    return;
  }

  const { importFrom = [], ignore = [] } = secondaryOptions ?? {};
  const definitions = getDefinitions(importFrom);
  const ignorePatterns = ignore.map(pattern => new RegExp(pattern));
  const fileDefinitions = new Set();
  addDefinitions(root, fileDefinitions);

  root.walkDecls(decl => {
    const valueIndex = decl.prop.length + (decl.raws.between ?? ':').length;
    getVarNames(decl.value).forEach(({ value: property, sourceIndex }) => {
      if (
        !definitions.has(property) &&
        !fileDefinitions.has(property) &&
        !ignorePatterns.some(pattern => pattern.test(property))
      ) {
        const index = valueIndex + sourceIndex;
        report({
          message: messages.rejected(property),
          node: decl,
          index,
          endIndex: index + property.length,
          result,
          ruleName,
        });
      }
    });
  });
};

rule.ruleName = ruleName;
rule.messages = messages;

export default createPlugin(ruleName, rule);
