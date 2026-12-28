import createLoadRemoteModule, {
  createRequires,
} from '@paciolan/remote-module-loader';
import { resolve } from './remote-component.config';

const loadSharedRemoteModule: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (url: string): Promise<any>;
} = createLoadRemoteModule({
  requires: createRequires(resolve),
});

/**
 * Load a commonjs module from a URL, resolving its `require()` calls from the
 * given modules.
 * @param url The URL of the module to load
 * @param resolveMap Modules the module can require. Defaults to the modules
 * this app shares with plugins.
 * @returns The module's exports
 */
export function loadRemoteModule(
  url: string,
  resolveMap: Record<string, unknown> = resolve
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  if (resolveMap === resolve) {
    return loadSharedRemoteModule(url);
  }
  return createLoadRemoteModule({ requires: createRequires(resolveMap) })(url);
}

export default loadRemoteModule;
