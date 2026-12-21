import type * as EsmPluginLoaderModule from './esmPluginLoader';

const SHARED_MODULES_KEY = '__DH_SHARED_PLUGIN_MODULES__';

// es-module-shims sets window.importShim as a side effect when imported.
const mockImportShim = Object.assign(jest.fn(), {
  addImportMap: jest.fn(),
});
jest.mock('es-module-shims', () => {
  (globalThis as unknown as { importShim: unknown }).importShim =
    mockImportShim;
  return {};
});

type EsmPluginLoader = typeof EsmPluginLoaderModule;

const blobsByUrl = new Map<string, Blob>();

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/**
 * Evaluate a generated re-export module by rewriting its `export` statements
 * into assignments, returning what an importer would see.
 */
async function evaluateReexportModule(
  url: string
): Promise<Record<string, unknown>> {
  const source = await readBlob(blobsByUrl.get(url) as Blob);
  const body = source
    .replace('export default ', 'exports.default = ')
    .replace(/export \{ (.*) \};/, (_, specifiers: string) =>
      specifiers
        .split(', ')
        .map(specifier => {
          const [local, name] = specifier.split(' as ');
          return `exports[${JSON.stringify(name)}] = ${local};`;
        })
        .join('\n')
    );
  const exports: Record<string, unknown> = {};
  // eslint-disable-next-line no-new-func
  new Function('window', 'exports', body)(window, exports);
  return exports;
}

/** Specifier -> blob URL for every import map entry added so far. */
function getImportMap(): Record<string, string> {
  return Object.assign(
    {},
    ...mockImportShim.addImportMap.mock.calls.map(([map]) => map.imports)
  );
}

function getSourceHook(): NonNullable<ESMSInitOptions['source']> {
  const sourceHook = window.esmsInitOptions?.source;
  if (sourceHook == null) {
    throw new Error('source hook not registered');
  }
  return sourceHook;
}

let loader: EsmPluginLoader;

beforeAll(() => {
  // jsdom doesn't implement createObjectURL.
  let counter = 0;
  URL.createObjectURL = jest.fn((blob: Blob) => {
    // eslint-disable-next-line no-plusplus
    const url = `blob:mock-${counter++}`;
    blobsByUrl.set(url, blob);
    return url;
  });
});

beforeEach(() => {
  // Fresh module state (shim readiness, registered specifiers) for each test
  jest.resetModules();
  // eslint-disable-next-line global-require
  loader = require('./esmPluginLoader');
  delete (window as unknown as Record<string, unknown>)[SHARED_MODULES_KEY];
  delete window.esmsInitOptions;
  mockImportShim.mockReset();
  mockImportShim.addImportMap.mockReset();
});

describe('loadEsModulePlugin', () => {
  const PLUGIN_URL = 'http://localhost/plugins/p/index.js';
  const PLUGIN_SOURCE = 'export default { name: "plugin" };';

  it('initializes es-module-shims in shim mode and imports via importShim', async () => {
    mockImportShim.mockResolvedValue({ default: { name: 'plugin' } });

    const result = await loader.loadEsModulePlugin(
      PLUGIN_URL,
      PLUGIN_SOURCE,
      {}
    );

    expect(window.esmsInitOptions).toMatchObject({ shimMode: true });
    expect(mockImportShim).toHaveBeenCalledWith(PLUGIN_URL);
    expect(result).toEqual({ default: { name: 'plugin' } });
  });

  it('exposes shared modules with their default and named exports', async () => {
    const react = { useState: jest.fn(), createElement: jest.fn() };
    const Log = { module: jest.fn() };
    const logInit = jest.fn();
    const logModule = { default: Log, Log, logInit };
    mockImportShim.mockResolvedValue({});

    await loader.loadEsModulePlugin(PLUGIN_URL, PLUGIN_SOURCE, {
      react,
      '@deephaven/log': logModule,
    });

    const imports = getImportMap();
    expect(Object.keys(imports).sort()).toEqual(['@deephaven/log', 'react']);
    expect(
      mockImportShim.addImportMap.mock.invocationCallOrder[0]
    ).toBeLessThan(mockImportShim.mock.invocationCallOrder[0]);

    // A module without an explicit default uses the value itself as default.
    const reactExports = await evaluateReexportModule(imports.react);
    expect(reactExports.default).toBe(react);
    expect(reactExports.useState).toBe(react.useState);
    expect(reactExports.createElement).toBe(react.createElement);

    const logExports = await evaluateReexportModule(imports['@deephaven/log']);
    expect(logExports.default).toBe(Log);
    expect(logExports.Log).toBe(Log);
    expect(logExports.logInit).toBe(logInit);
  });

  it('exposes export names that are reserved words or clash with wrapper bindings', async () => {
    const dep = { public: 1, class: 2, __m: 3, __e0: 4, default: 5 };
    mockImportShim.mockResolvedValue({});

    await loader.loadEsModulePlugin(PLUGIN_URL, PLUGIN_SOURCE, { dep });

    const depExports = await evaluateReexportModule(getImportMap().dep);
    expect(depExports).toEqual(dep);
  });

  it('maps previously loaded ES module plugins to their entry URL', async () => {
    const pluginA = { default: { name: 'a' } };
    mockImportShim.mockResolvedValueOnce(pluginA).mockResolvedValue({});

    await loader.loadEsModulePlugin(PLUGIN_URL, PLUGIN_SOURCE, {});
    await loader.loadEsModulePlugin(
      'http://localhost/plugins/b/index.js',
      PLUGIN_SOURCE,
      { '@scope/plugin-a': pluginA }
    );

    // Importers share the loaded module instance (and its live bindings)
    // rather than a snapshot wrapper.
    expect(getImportMap()['@scope/plugin-a']).toBe(PLUGIN_URL);
  });

  it('only adds specifiers that are not already exposed', async () => {
    const react = {};
    const pluginA = { default: { name: 'a' } };
    mockImportShim.mockResolvedValue({});

    await loader.loadEsModulePlugin(PLUGIN_URL, PLUGIN_SOURCE, { react });
    await loader.loadEsModulePlugin(PLUGIN_URL, PLUGIN_SOURCE, {
      react,
      '@scope/plugin-a': pluginA,
    });
    await loader.loadEsModulePlugin(PLUGIN_URL, PLUGIN_SOURCE, {
      react,
      '@scope/plugin-a': pluginA,
    });

    const calls = mockImportShim.addImportMap.mock.calls.map(([map]) =>
      Object.keys(map.imports)
    );
    expect(calls).toEqual([['react'], ['@scope/plugin-a']]);
    const pluginExports = await evaluateReexportModule(
      getImportMap()['@scope/plugin-a']
    );
    expect(pluginExports.default).toBe(pluginA.default);
  });

  it('serves the prefetched entry source only while it is being imported', async () => {
    const defaultSourceHook = jest
      .fn()
      .mockResolvedValue({ type: 'js', source: 'from network' });
    const chunkUrl = 'http://localhost/plugins/p/chunk.js';
    const served: unknown[] = [];
    mockImportShim.mockImplementation(async (url: string) => {
      served.push(await getSourceHook()(url, {}, '', defaultSourceHook));
      served.push(await getSourceHook()(chunkUrl, {}, url, defaultSourceHook));
      return {};
    });

    await loader.loadEsModulePlugin(PLUGIN_URL, PLUGIN_SOURCE, {});

    expect(served).toEqual([
      { type: 'js', source: PLUGIN_SOURCE },
      { type: 'js', source: 'from network' },
    ]);
    expect(defaultSourceHook).toHaveBeenCalledTimes(1);
    expect(defaultSourceHook).toHaveBeenCalledWith(chunkUrl, {}, PLUGIN_URL);

    // After the import, the entry is no longer served from memory
    expect(
      await getSourceHook()(PLUGIN_URL, {}, '', defaultSourceHook)
    ).toEqual({
      type: 'js',
      source: 'from network',
    });
  });

  it('keys prefetched sources by resolved URL', async () => {
    const resolved = new URL('/plugins/p/index.js', document.baseURI).href;
    let served: unknown;
    mockImportShim.mockImplementation(async () => {
      served = await getSourceHook()(resolved, {}, '', jest.fn());
      return {};
    });

    await loader.loadEsModulePlugin('/plugins/p/index.js', PLUGIN_SOURCE, {});

    expect(served).toEqual({ type: 'js', source: PLUGIN_SOURCE });
  });
});
