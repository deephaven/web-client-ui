import Log from '@deephaven/log';

const log = Log.module('@deephaven/app-utils.esmPluginLoader');

/**
 * Global registry of shared modules keyed by their bare specifier (e.g.
 * `react`, `@deephaven/components`, or another plugin's package name). The
 * generated blob re-export modules read the live instance from here so plugin
 * imports share the host's singletons rather than bundling their own copies.
 */
const SHARED_MODULES_KEY = '__DH_SHARED_PLUGIN_MODULES__';

declare global {
  interface Window {
    [SHARED_MODULES_KEY]?: Record<string, unknown>;
  }
}

/**
 * Export names are emitted as `export { local as name }` aliases, which may be
 * any IdentifierName (including reserved words like `default` or `public`), and
 * never clash with the wrapper's own bindings.
 */
const EXPORT_NAME_REGEX = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Blob URLs of the re-export modules already added to the import map, keyed by
 * bare specifier. The first module registered for a specifier wins, matching
 * import map semantics.
 */
const sharedModuleUrls = new Map<string, string>();

/**
 * Resolved entry URLs of ES module plugins, keyed by their module namespace.
 * Mapping a plugin's package name to this URL makes importers share the
 * already-loaded module instance, keeping its live bindings.
 */
const esModuleUrls = new WeakMap<object, string>();

/**
 * Plugin entry sources that have already been fetched, keyed by resolved URL.
 * The es-module-shims source hook serves these so the entry is not fetched a
 * second time when it is imported.
 */
const prefetchedSources = new Map<string, string>();

function getSharedModules(): Record<string, unknown> {
  if (window[SHARED_MODULES_KEY] == null) {
    window[SHARED_MODULES_KEY] = {};
  }
  return window[SHARED_MODULES_KEY] as Record<string, unknown>;
}

/**
 * Create a blob URL for an ES module that re-exports a shared module. The
 * generated module reads the live instance from the shared module registry so
 * plugins and the host share the exact same instance.
 * @param specifier The bare specifier (e.g. `react`) used as the registry key
 * @param value The module value to re-export
 * @returns A blob URL referencing the generated ES module
 */
function createReexportModule(specifier: string, value: unknown): string {
  const namedExports =
    value != null && typeof value === 'object'
      ? Object.keys(value as Record<string, unknown>).filter(
          key => key !== 'default' && EXPORT_NAME_REGEX.test(key)
        )
      : [];

  const registryAccess = `window[${JSON.stringify(
    SHARED_MODULES_KEY
  )}][${JSON.stringify(specifier)}]`;

  const lines = [
    `const __m = ${registryAccess};`,
    // If the module has an explicit default, use it; otherwise the module value
    // itself is the default (e.g. the React object for `react`).
    'export default (__m && __m.default !== undefined) ? __m.default : __m;',
    ...namedExports.map(
      (name, i) => `const __e${i} = __m[${JSON.stringify(name)}];`
    ),
  ];
  if (namedExports.length > 0) {
    lines.push(
      `export { ${namedExports
        .map((name, i) => `__e${i} as ${name}`)
        .join(', ')} };`
    );
  }

  const blob = new Blob([lines.join('\n')], {
    type: 'application/javascript',
  });
  return URL.createObjectURL(blob);
}

/**
 * Expose modules to ES module plugins under their bare specifiers. ES module
 * plugins loaded earlier map to their own entry URL; anything else (host
 * singletons, CommonJS plugins) maps to a blob re-export module. Specifiers
 * that are already
 * exposed are skipped, so this is cheap to call before every plugin import and
 * picks up plugins registered in the resolve map since the last call.
 * es-module-shims must be loaded first.
 * @param modules Modules keyed by bare specifier
 */
function registerSharedModules(modules: Record<string, unknown>): void {
  const sharedModules = getSharedModules();
  const imports: Record<string, string> = {};
  Object.entries(modules).forEach(([specifier, value]) => {
    if (sharedModuleUrls.has(specifier)) {
      return;
    }
    let url =
      value != null && typeof value === 'object'
        ? esModuleUrls.get(value)
        : undefined;
    if (url == null) {
      sharedModules[specifier] = value;
      url = createReexportModule(specifier, value);
    }
    sharedModuleUrls.set(specifier, url);
    imports[specifier] = url;
  });
  if (Object.keys(imports).length > 0) {
    window.importShim.addImportMap({ imports });
    log.debug('Added shared modules to import map', Object.keys(imports));
  }
}

/**
 * es-module-shims source hook. Serves plugin entries that were already fetched
 * by the host, and defers to the default (network) loader for everything else
 * (lazy chunks, ...).
 */
const resolvePluginSource: NonNullable<ESMSInitOptions['source']> = async (
  url,
  fetchOpts,
  parent,
  defaultSourceHook
) => {
  const source = prefetchedSources.get(url);
  if (source != null) {
    return { type: 'js', source };
  }
  return defaultSourceHook(url, fetchOpts, parent);
};

let esModuleShimsPromise: Promise<void> | null = null;

/**
 * Lazily load and initialize es-module-shims in shim mode. Shim mode only
 * processes modules loaded through `importShim`, so the host's own module
 * scripts are never touched, import maps can be added at runtime on every
 * browser, and our source hook can feed already-fetched plugin entries.
 */
function ensureEsModuleShims(): Promise<void> {
  if (esModuleShimsPromise == null) {
    // esmsInitOptions must be set before es-module-shims evaluates
    window.esmsInitOptions = {
      ...window.esmsInitOptions,
      shimMode: true,
      source: resolvePluginSource,
    };
    esModuleShimsPromise = import('es-module-shims').then(() => {
      log.debug('es-module-shims loaded');
    });
  }
  return esModuleShimsPromise;
}

/**
 * Load an ES module plugin whose entry source has already been fetched. The
 * source is handed to es-module-shims through the source hook so it is not
 * fetched again, while relative chunk imports still resolve against `pluginUrl`.
 * @param pluginUrl The URL of the ESM plugin entry, after any redirects
 * @param source The already-fetched entry source
 * @param sharedModules Modules the plugin may import by bare specifier: host
 *   singletons and previously loaded plugins
 * @returns The loaded module exports
 */
export async function loadEsModulePlugin(
  pluginUrl: string,
  source: string,
  sharedModules: Record<string, unknown>
): Promise<unknown> {
  await ensureEsModuleShims();
  registerSharedModules(sharedModules);
  const resolvedUrl = new URL(pluginUrl, document.baseURI).href;
  prefetchedSources.set(resolvedUrl, source);
  try {
    const pluginModule = await window.importShim(resolvedUrl);
    esModuleUrls.set(pluginModule, resolvedUrl);
    return pluginModule;
  } finally {
    prefetchedSources.delete(resolvedUrl);
  }
}

export default loadEsModulePlugin;
