import Log from '@deephaven/log';

const log = Log.module('@deephaven/app-utils.esmPluginLoader');

/**
 * Property the `meta` hook sets on `import.meta` of generated shared modules to
 * hand them their module value.
 */
const SHARED_MODULE_META_KEY = 'deephavenSharedModule';

/**
 * Export names are emitted as `export { local as name }` aliases, which may be
 * any IdentifierName (including reserved words like `default` or `public`), and
 * never clash with the wrapper's own bindings.
 */
const EXPORT_NAME_REGEX = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Import map URLs of the shared modules already exposed, keyed by bare
 * specifier. The first module registered for a specifier wins, matching import
 * map semantics.
 */
const sharedModuleUrls = new Map<string, string>();

/**
 * Values of the generated shared modules, keyed by their placeholder URL. The
 * source and meta hooks serve these, so the URLs are never fetched.
 */
const sharedModuleValues = new Map<string, unknown>();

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

/**
 * Generate the source of an ES module that re-exports a shared module. The
 * value is read from `import.meta`, which the meta hook populates, so plugins
 * and the host share the exact same instance.
 * @param value The module value to re-export
 * @returns The ES module source
 */
function createReexportSource(value: unknown): string {
  const namedExports =
    value != null && typeof value === 'object'
      ? Object.keys(value as Record<string, unknown>).filter(
          key => key !== 'default' && EXPORT_NAME_REGEX.test(key)
        )
      : [];

  const lines = [
    `const __m = import.meta.${SHARED_MODULE_META_KEY};`,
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
  return lines.join('\n');
}

/**
 * Expose modules to ES module plugins under their bare specifiers. ES module
 * plugins loaded earlier map to their own entry URL; anything else (host
 * singletons, CommonJS plugins) maps to a placeholder URL whose generated
 * re-export module is served by the hooks. Specifiers that are already exposed
 * are skipped, so this is cheap to call before every plugin import and
 * picks up plugins registered in the resolve map since the last call.
 * es-module-shims must be loaded first.
 * @param modules Modules keyed by bare specifier
 */
function registerSharedModules(modules: Record<string, unknown>): void {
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
      url = new URL(
        `__deephaven-shared-modules__/${encodeURIComponent(specifier)}.js`,
        document.baseURI
      ).href;
      sharedModuleValues.set(url, value);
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
 * es-module-shims source hook. Serves generated shared modules and plugin
 * entries that were already fetched by the host, and defers to the default
 * (network) loader for everything else (lazy chunks, ...).
 */
const resolvePluginSource: NonNullable<ESMSInitOptions['source']> = async (
  url,
  fetchOpts,
  parent,
  defaultSourceHook
) => {
  if (sharedModuleValues.has(url)) {
    return {
      type: 'js',
      source: createReexportSource(sharedModuleValues.get(url)),
    };
  }
  const source = prefetchedSources.get(url);
  if (source != null) {
    return { type: 'js', source };
  }
  return defaultSourceHook(url, fetchOpts, parent);
};

/**
 * es-module-shims meta hook. Hands each generated shared module its value
 * through `import.meta`, keeping the values out of the global scope.
 */
const setSharedModuleMeta: NonNullable<ESMSInitOptions['meta']> = (
  meta,
  url
) => {
  if (sharedModuleValues.has(url)) {
    // eslint-disable-next-line no-param-reassign
    meta[SHARED_MODULE_META_KEY] = sharedModuleValues.get(url);
  }
};

let esModuleShimsPromise: Promise<void> | null = null;

/**
 * Lazily load and initialize es-module-shims in shim mode. Shim mode only
 * processes modules loaded through `importShim`, so the host's own module
 * scripts are never touched, import maps can be added at runtime on every
 * browser, and our hooks can serve generated and already-fetched modules.
 */
function ensureEsModuleShims(): Promise<void> {
  if (esModuleShimsPromise == null) {
    // esmsInitOptions must be set before es-module-shims evaluates
    window.esmsInitOptions = {
      ...window.esmsInitOptions,
      shimMode: true,
      source: resolvePluginSource,
      meta: setSharedModuleMeta,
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
