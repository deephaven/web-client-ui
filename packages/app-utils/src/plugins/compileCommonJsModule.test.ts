import compileCommonJsModule from './compileCommonJsModule';
import { resolve } from './remote-component.config';

function load(source: string): unknown {
  const evaluate = compileCommonJsModule(source);
  if (evaluate == null) {
    throw new Error('Expected CommonJS source');
  }
  return evaluate();
}

describe('compileCommonJsModule', () => {
  it('evaluates the source and returns module.exports', () => {
    expect(load('module.exports = { name: "plugin" };')).toEqual({
      name: 'plugin',
    });
  });

  it('supports assigning to exports directly', () => {
    expect(load('exports.foo = 1; exports.bar = 2;')).toEqual({
      foo: 1,
      bar: 2,
    });
  });

  it('resolves require calls against the host resolve map', () => {
    expect(load('module.exports = require("react");')).toBe(resolve.react);
  });

  it('throws for unknown requires when evaluated', () => {
    expect(() =>
      load('module.exports = require("not-a-real-module");')
    ).toThrow(/Could not require 'not-a-real-module'/);
  });

  it('does not evaluate the source until called', () => {
    const evaluate = compileCommonJsModule('throw new Error("evaluated");');
    expect(evaluate).not.toBeNull();
    expect(() => evaluate?.()).toThrow('evaluated');
  });

  it('treats a dynamic import() as CommonJS', () => {
    expect(
      compileCommonJsModule('module.exports = () => import("./lazy.js");')
    ).not.toBeNull();
  });

  it.each([
    ['a static import', 'import React from "react";'],
    ['an export statement', 'export default {};'],
    ['import.meta', 'const url = import.meta.url;'],
    ['top-level await', 'const m = await import("./lazy.js");'],
  ])('returns null for ES module source with %s', (_, source) => {
    expect(compileCommonJsModule(source)).toBeNull();
  });

  it('returns null when a Content Security Policy blocks eval', () => {
    const OriginalFunction = global.Function;
    global.Function = jest.fn(() => {
      throw new EvalError('unsafe-eval is not allowed');
    }) as unknown as FunctionConstructor;
    try {
      expect(compileCommonJsModule('module.exports = {};')).toBeNull();
    } finally {
      global.Function = OriginalFunction;
    }
  });
});
