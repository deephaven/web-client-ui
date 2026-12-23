import {
  expandKey,
  isKeyWithinRoot,
  isRelativeKey,
  makeRelativeKey,
} from './PersistentStateKeyUtils';

const DEEP_KEY_ROOT = '/ui.panel/ui.flex/ui.table:key';

describe('makeRelativeKey', () => {
  it.each([
    ['/ui.panel::type', '/ui.panel', '.::type'],
    ['/ui.panel/ui.table::type', '/ui.panel', './ui.table::type'],
    [
      '/ui.panel/ui.flex/ui.table:key::type',
      '/ui.panel',
      './ui.flex/ui.table:key::type',
    ],
    [`${DEEP_KEY_ROOT}::type`, DEEP_KEY_ROOT, '.::type'],
    [`${DEEP_KEY_ROOT}/ui.text::type`, DEEP_KEY_ROOT, './ui.text::type'],
  ])('replaces the key root in %s with root %s', (key, keyRoot, expected) => {
    expect(makeRelativeKey(key, keyRoot)).toBe(expected);
  });

  it.each([
    [
      'an id that only shares a prefix',
      '/ui.panel2/ui.table::type',
      '/ui.panel',
    ],
    ['an id outside the key root', 'other-panel::type', '/ui.panel'],
    [
      'a key that contains the key root later on',
      'a/ui.panel::type',
      '/ui.panel',
    ],
    ['an ancestor of the key root', '/ui.panel/ui.flex::type', DEEP_KEY_ROOT],
    [
      'a sibling whose key extends the root key',
      '/ui.panel/ui.flex/ui.table:key2::type',
      DEEP_KEY_ROOT,
    ],
  ])('leaves %s unchanged', (_, key, keyRoot) => {
    expect(makeRelativeKey(key, keyRoot)).toBe(key);
  });

  it.each([
    ['undefined', undefined],
    ['empty', ''],
  ])('leaves keys unchanged when the key root is %s', (_, keyRoot) => {
    expect(makeRelativeKey('/ui.panel::type', keyRoot)).toBe('/ui.panel::type');
  });
});

describe('isKeyWithinRoot', () => {
  it.each([
    ['/ui.panel::type', true],
    ['/ui.panel/ui.table::type', true],
    ['/ui.panel2/ui.table::type', false],
    ['a/ui.panel::type', false],
  ])('checks %s against the key root', (key, expected) => {
    expect(isKeyWithinRoot(key, '/ui.panel')).toBe(expected);
  });
});

describe('isRelativeKey', () => {
  it.each(['.::type', './ui.table::type'])('is true for %s', key => {
    expect(isRelativeKey(key)).toBe(true);
  });

  it.each(['/ui.panel::type', 'panel::type', '.foo::type', '..::type', ''])(
    'is false for %s',
    key => {
      expect(isRelativeKey(key)).toBe(false);
    }
  );
});

describe('expandKey', () => {
  it.each([
    ['.::type', '/ui.panel', '/ui.panel::type'],
    ['./ui.table::type', '/ui.panel', '/ui.panel/ui.table::type'],
    ['.::type', DEEP_KEY_ROOT, `${DEEP_KEY_ROOT}::type`],
    ['./ui.text::type', DEEP_KEY_ROOT, `${DEEP_KEY_ROOT}/ui.text::type`],
  ])('replaces the . in %s with root %s', (key, keyRoot, expected) => {
    expect(expandKey(key, keyRoot)).toBe(expected);
  });

  it.each(['/ui.panel/ui.table::type', 'other-panel::type', '.foo::type'])(
    'leaves %s unchanged',
    key => {
      expect(expandKey(key, '/ui.panel')).toBe(key);
    }
  );

  it.each([
    ['undefined', undefined],
    ['empty', ''],
  ])('throws for a relative key when the key root is %s', (_, keyRoot) => {
    expect(() => expandKey('./ui.table::type', keyRoot)).toThrow();
  });

  it.each([
    ['undefined', undefined],
    ['empty', ''],
  ])('leaves full keys unchanged when the key root is %s', (_, keyRoot) => {
    expect(expandKey('/ui.panel::type', keyRoot)).toBe('/ui.panel::type');
  });

  it.each([
    ['/ui.panel::type', '/ui.panel'],
    ['/ui.panel/ui.table::type', '/ui.panel'],
    ['/ui.panel2/ui.table::type', '/ui.panel'],
    [`${DEEP_KEY_ROOT}::type`, DEEP_KEY_ROOT],
    [`${DEEP_KEY_ROOT}/ui.text::type`, DEEP_KEY_ROOT],
    ['/ui.panel/ui.flex/ui.table:key2::type', DEEP_KEY_ROOT],
  ])('reverses makeRelativeKey for %s with root %s', (key, keyRoot) => {
    expect(expandKey(makeRelativeKey(key, keyRoot), keyRoot)).toBe(key);
  });
});
