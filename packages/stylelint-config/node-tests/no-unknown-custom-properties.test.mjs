// Runs with `node --test` rather than Jest, which can't load stylelint or this
// rule because they're ESM.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, test } from 'node:test';
import stylelint from 'stylelint';
import plugin from '../no-unknown-custom-properties.mjs';

const { ruleName, messages } = plugin.rule;
const configPath = fileURLToPath(new URL('../index.js', import.meta.url));
const initialCwd = process.cwd();
let projectDir;

/**
 * Creates a project with the given files and makes it the working directory
 * @param {Record<string, string>} files File contents by relative path
 * @returns {string} The project directory
 */
function createProject(files = {}) {
  projectDir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'no-unknown-custom-properties-'))
  );
  Object.entries(files).forEach(([file, content]) => {
    const filePath = path.join(projectDir, file);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content);
  });
  process.chdir(projectDir);
  return projectDir;
}

async function lint(code, options = true) {
  const { results } = await stylelint.lint({
    code,
    config: { plugins: [plugin], rules: { [ruleName]: options } },
  });
  return results[0].warnings;
}

async function lintMessages(code, options) {
  return (await lint(code, options)).map(({ text }) => text);
}

afterEach(() => {
  process.chdir(initialCwd);
  fs.rmSync(projectDir, { recursive: true, force: true });
});

test('reports unknown properties, with or without a fallback', async () => {
  createProject();
  assert.deepEqual(
    await lintMessages(
      'a { color: var(--missing); background: var(--fallback, var(--nested, red)); }'
    ),
    [
      messages.rejected('--missing'),
      messages.rejected('--fallback'),
      messages.rejected('--nested'),
    ]
  );
});

test('reports the position of the property', async () => {
  createProject();
  const line = '  color: var(/* note */ --missing, red);';
  const [warning] = await lint(`a {\n${line}\n}`);
  const column = line.indexOf('--missing') + 1;
  assert.deepEqual(
    [warning.line, warning.column, warning.endColumn],
    [2, column, column + '--missing'.length]
  );
});

test('accepts properties declared or registered in stylesheets', async () => {
  createProject({
    'src/theme.css': `
      :root { --color: red; }
      @property --size { syntax: '<length>'; inherits: false; initial-value: 0; }
    `,
  });
  assert.deepEqual(
    await lintMessages(
      'a { --local: 1px; color: var(--color); width: var(--size); height: var(--local); }'
    ),
    []
  );
});

test('accepts properties set by scripts', async () => {
  createProject({
    'src/Box.tsx': `
      const style = { '--box-color': color };
      element.style.setProperty('--box-size', size);
    `,
  });
  assert.deepEqual(
    await lintMessages(
      'a { color: var(--box-color); width: var(--box-size); }'
    ),
    []
  );
});

test('ignores test data and setProperty prefixes', async () => {
  createProject({
    'src/Box.test.tsx': "const style = { '--test-only': 'red' };",
    'src/Item.ts': "element.style.setProperty('--item-' + id, color);",
  });
  assert.deepEqual(
    await lintMessages('a { color: var(--test-only); width: var(--item-); }'),
    [messages.rejected('--test-only'), messages.rejected('--item-')]
  );
});

test('accepts properties installed packages declare or read', async () => {
  createProject({
    'node_modules/@deephaven/components/dist/theme.css': `
      :root { --dh-color: red; }
      a { color: var(--dh-override); }
    `,
    'node_modules/@adobe/react-spectrum/dist/main.css':
      '.tag { height: var(--spectrum-tag-height); }',
  });
  assert.deepEqual(
    await lintMessages(
      'a { color: var(--dh-color); background: var(--dh-override); height: var(--spectrum-tag-height); }'
    ),
    []
  );
});

test('ignores build output and workspace packages', async () => {
  const dir = createProject({
    'packages/components/dist/theme.css': ':root { --stale: red; }',
  });
  fs.mkdirSync(path.join(dir, 'node_modules/@deephaven'), { recursive: true });
  fs.symlinkSync(
    path.join(dir, 'packages/components'),
    path.join(dir, 'node_modules/@deephaven/components'),
    'junction'
  );
  assert.deepEqual(await lintMessages('a { color: var(--stale); }'), [
    messages.rejected('--stale'),
  ]);
});

test('skips stylesheets that do not parse', async () => {
  createProject({
    'src/broken.css': 'a { color: red',
    'src/theme.css': ':root { --color: red; }',
  });
  assert.deepEqual(await lintMessages('a { color: var(--color); }'), []);
});

test('only checks var() functions', async () => {
  createProject();
  assert.deepEqual(
    await lintMessages(
      'a { content: "var(--string)"; color: /* var(--comment) */ VAR(--upper); }'
    ),
    [messages.rejected('--upper')]
  );
});

test('adds importFrom stylesheets', async () => {
  createProject({
    'node_modules/vendor/theme.css': ':root { --vendor: red; }',
  });
  const code = 'a { color: var(--vendor); }';
  assert.deepEqual(await lintMessages(code), [messages.rejected('--vendor')]);
  assert.deepEqual(
    await lintMessages(code, [
      true,
      { importFrom: 'node_modules/vendor/*.css' },
    ]),
    []
  );
});

test('skips ignored properties', async () => {
  createProject();
  const code = 'a { color: var(--legacy-color); width: var(--width); }';
  assert.deepEqual(await lintMessages(code, [true, { ignore: '^--legacy-' }]), [
    messages.rejected('--width'),
  ]);
  assert.deepEqual(
    await lintMessages(code, [true, { ignore: ['^--legacy-', '^--width$'] }]),
    []
  );
});

test('is enabled by @deephaven/stylelint-config', async () => {
  createProject();
  const { results } = await stylelint.lint({
    code: 'a {\n  color: var(--missing);\n}\n',
    config: { extends: [configPath] },
  });
  assert.deepEqual(
    results[0].warnings
      .filter(warning => warning.rule === ruleName)
      .map(({ text }) => text),
    [messages.rejected('--missing')]
  );
});
