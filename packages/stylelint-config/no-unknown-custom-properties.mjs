// Browsers don't report a var() whose custom property is never defined: they
// use its fallback or drop the declaration. This rule reports them, including
// those with a fallback, which csstools/value-no-unknown-custom-properties
// skips.
import fs from 'node:fs';
import path from 'node:path';
import fg from 'fast-glob';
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
const PROJECT_SCRIPTS = '**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}';
const PACKAGE_STYLES = [
  'node_modules/@deephaven/*/{dist,styles}/**/*.css',
  'node_modules/@adobe/react-spectrum/dist/**/*.css',
];
const PROJECT_IGNORE = ['**/node_modules/**', '**/dist/**', '**/build/**'];
// Test data can contain deliberately invalid property names
const SCRIPT_IGNORE = [
  ...PROJECT_IGNORE,
  '**/*.{test,spec}.*',
  '**/__tests__/**',
  '**/__mocks__/**',
];

// `'--name': value` in a style object, or `setProperty('--name', value)`
const SCRIPT_PATTERN =
  /['"](--[\w-]+)['"]\s*:|setProperty\(\s*['"](--[\w-]+)['"]\s*,/g;

// Long enough to share the definitions across the files of one lint run,
// short enough that watch mode and editors see changes to other files
const CACHE_TTL_MS = 5000;
const definitionCache = new Map();

/**
 * Removes files of workspace packages, which resolve outside node_modules.
 * Their source is already a project file, and their dist may be stale.
 * Installed packages stay, including symlinked ones (e.g. pnpm).
 * @param {string[]} files Paths starting with node_modules/<scope>/<name>/
 * @returns {string[]} The files of installed packages
 */
function withoutWorkspacePackages(files) {
  const isInstalled = new Map();
  return files.filter(file => {
    const packageDir = file.split('/').slice(0, 3).join('/');
    if (!isInstalled.has(packageDir)) {
      isInstalled.set(
        packageDir,
        path
          .relative(process.cwd(), fs.realpathSync(packageDir))
          .split(path.sep)
          .includes('node_modules')
      );
    }
    return isInstalled.get(packageDir);
  });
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
      const name = node.nodes.find(
        child => child.type !== 'comment' && child.type !== 'space'
      );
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
    let root;
    try {
      root = postcss.parse(fs.readFileSync(file, 'utf8'), { from: file });
    } catch {
      // A stylesheet that doesn't parse, e.g. one stylelint ignores, defines
      // nothing. If it's linted, stylelint reports the syntax error itself.
      return;
    }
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
  addStylesheets(
    fg.sync(PROJECT_STYLES, { ignore: PROJECT_IGNORE }),
    definitions
  );
  fg.sync(PROJECT_SCRIPTS, { ignore: SCRIPT_IGNORE }).forEach(file => {
    const source = fs.readFileSync(file, 'utf8');
    Array.from(source.matchAll(SCRIPT_PATTERN), ([, key, property]) =>
      definitions.add(key ?? property)
    );
  });
  addStylesheets(
    withoutWorkspacePackages(fg.sync(PACKAGE_STYLES)),
    definitions,
    true
  );
  addStylesheets(fg.sync(importFrom), definitions);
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

  // Stylelint accepts a single string as well as an array
  const importFrom = [secondaryOptions?.importFrom ?? []].flat();
  const ignore = [secondaryOptions?.ignore ?? []].flat();
  const definitions = getDefinitions(importFrom);
  const ignorePatterns = ignore.map(pattern => new RegExp(pattern));
  const fileDefinitions = new Set();
  addDefinitions(root, fileDefinitions);

  root.walkDecls(decl => {
    const valueIndex = decl.prop.length + (decl.raws.between ?? ':').length;
    // decl.value has comments removed, so positions come from the raw value
    const value = decl.raws.value?.raw ?? decl.value;
    getVarNames(value).forEach(({ value: property, sourceIndex }) => {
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
