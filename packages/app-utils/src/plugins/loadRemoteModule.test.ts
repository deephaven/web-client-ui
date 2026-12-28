import React from 'react';
import { loadRemoteModule } from './loadRemoteModule';

const MODULE_SOURCE = "module.exports = require('dependency');";

const mockFetcher = jest.fn(async (_url: string) => MODULE_SOURCE);

jest.mock('@paciolan/remote-module-loader', () => {
  const actual = jest.requireActual('@paciolan/remote-module-loader');
  return {
    ...actual,
    __esModule: true,
    default: (options: Record<string, unknown>) =>
      actual.default({
        ...options,
        fetcher: (url: string) => mockFetcher(url),
      }),
  };
});

jest.mock('./remote-component.config', () => ({
  resolve: {
    dependency: 'shared dependency',
    react: jest.requireActual('react'),
  },
}));

it('resolves requires from the shared modules by default', async () => {
  await expect(loadRemoteModule('https://plugins/default.js')).resolves.toBe(
    'shared dependency'
  );
});

it('resolves requires from the given resolve map', async () => {
  await expect(
    loadRemoteModule('https://plugins/custom.js', {
      dependency: 'custom dependency',
    })
  ).resolves.toBe('custom dependency');
});

it('throws for modules missing from the given resolve map', async () => {
  await expect(
    loadRemoteModule('https://plugins/missing.js', { react: React })
  ).rejects.toThrow("Could not require 'dependency'");
});
