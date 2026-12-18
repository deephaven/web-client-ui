import { createRequires } from '@paciolan/remote-module-loader';
import { resolve } from './remote-component.config';

const requires = createRequires(resolve);

/**
 * Compile a CommonJS plugin bundle without evaluating it. `require` calls
 * resolve against the host resolve map so the plugin shares the host's
 * singletons.
 *
 * ES module syntax (`import`/`export` statements, `import.meta`, top-level
 * `await`) is a SyntaxError in a function body, so the browser's own parser
 * tells us the source is not CommonJS. An EvalError means a Content Security
 * Policy blocks `unsafe-eval`, so CommonJS cannot run at all.
 * @param source The plugin entry source
 * @returns A function that evaluates the module and returns its exports, or
 *   null if the source cannot be loaded as CommonJS
 */
export function compileCommonJsModule(source: string): (() => unknown) | null {
  let evaluate: (...args: unknown[]) => void;
  try {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
    evaluate = new Function('require', 'module', 'exports', source) as (
      ...args: unknown[]
    ) => void;
  } catch (e) {
    if (e instanceof SyntaxError || e instanceof EvalError) {
      return null;
    }
    throw e;
  }
  return () => {
    const module = { exports: {} };
    evaluate(requires, module, module.exports);
    return module.exports;
  };
}

export default compileCommonJsModule;
