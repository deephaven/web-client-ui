# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [2.0.0-beta.0](https://github.com/deephaven/web-client-ui/compare/v1.35.0...v2.0.0-beta.0) (2026-12-23)

### ⚠ BREAKING CHANGES

- Styles are plain CSS. `@deephaven/components` no longer
  ships Sass (`scss/`) or depends on `bootstrap`: import
  `@deephaven/components/styles/BaseStyleSheet.css` and use the `--dh-*`
  CSS custom properties instead of Sass variables and mixins. Bootstrap
  classes Deephaven doesn't use are removed. The `css/` build outputs of
  `@deephaven/components` and `@deephaven/golden-layout` are removed;
  golden-layout's stylesheets are in `styles/`.
  `@deephaven/stylelint-config` no longer lints SCSS and requires
  stylelint 17. `@deephaven/babel-preset` no longer handles `.scss`
  imports.

  [DH-24131]: https://deephaven.atlassian.net/browse/DH-24131?atlOrigin=eyJpIjoiNWRkNTljNzYxNjVmNDY3MDlhMDU5Y2ZhYzA5YTRkZjUiLCJwIjoiZ2l0aHViLWNvbS1KU1cifQ

  ***

### Features

- DH-24131: Migrate styles from Sass to plain CSS ([#2780](https://github.com/deephaven/web-client-ui/issues/2780)) ([2adfff7](https://github.com/deephaven/web-client-ui/commit/2adfff7c99b0c84c9a7f8e78acccdb992bc46dad)), references [deephaven/deephaven-plugins#1442](https://github.com/deephaven/deephaven-plugins/issues/1442) [#1680](https://github.com/deephaven/web-client-ui/issues/1680) [deephaven/deephaven-plugins#1442](https://github.com/deephaven/deephaven-plugins/issues/1442) [#2774](https://github.com/deephaven/web-client-ui/issues/2774)

## [1.35.0](https://github.com/deephaven/web-client-ui/compare/v1.34.3...v1.35.0) (2026-12-02)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [1.34.0](https://github.com/deephaven/web-client-ui/compare/v1.33.2...v1.34.0) (2026-11-18)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [1.32.0](https://github.com/deephaven/web-client-ui/compare/v1.31.0...v1.32.0) (2026-10-19)

### Bug Fixes

- DH-24025: Windows esm import paths ([#2773](https://github.com/deephaven/web-client-ui/issues/2773)) ([5819838](https://github.com/deephaven/web-client-ui/commit/581983882efbf174c66257eb1cbe1b6564f906fa))

## [1.29.0](https://github.com/deephaven/web-client-ui/compare/v1.28.1...v1.29.0) (2026-09-11)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [1.28.0](https://github.com/deephaven/web-client-ui/compare/v1.27.5...v1.28.0) (2026-08-27)

### Features

- DH-23468: Expose http2 config from factory ([2446346](https://github.com/deephaven/web-client-ui/commit/2446346354ef584c1e6df83311da3fe61ce3372b))

## [1.15.0](https://github.com/deephaven/web-client-ui/compare/v1.14.0...v1.15.0) (2026-02-25)

### Features

- DH-21726: Debug log hasStatusCode unexpected status code ([#2625](https://github.com/deephaven/web-client-ui/issues/2625)) ([932df8d](https://github.com/deephaven/web-client-ui/commit/932df8d49edfa2ff141803d569ce9629c8541bd4))

## [1.10.0](https://github.com/deephaven/web-client-ui/compare/v1.9.0...v1.10.0) (2025-11-20)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [1.9.0](https://github.com/deephaven/web-client-ui/compare/v1.8.0...v1.9.0) (2025-11-12)

### Features

- DH-20769: Use new JS API in useViewportData to retrieve data ([#2557](https://github.com/deephaven/web-client-ui/issues/2557)) ([4d7c106](https://github.com/deephaven/web-client-ui/commit/4d7c106b018ba5f16b4f127170d65ed7b69129ca))

## [1.8.0](https://github.com/deephaven/web-client-ui/compare/v1.7.1...v1.8.0) (2025-10-16)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [1.7.1](https://github.com/deephaven/web-client-ui/compare/v1.7.0...v1.7.1) (2025-10-02)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [1.5.3](https://github.com/deephaven/web-client-ui/compare/v1.5.2...v1.5.3) (2025-09-10)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [1.3.0](https://github.com/deephaven/web-client-ui/compare/v1.2.0...v1.3.0) (2025-07-23)

### Features

- DH-19897: Handle missing jsapi/dh-internal.js files on core workers ([#2501](https://github.com/deephaven/web-client-ui/issues/2501)) ([7ecb9ac](https://github.com/deephaven/web-client-ui/commit/7ecb9acb027846cf7f71d2cac9e7f844f751e734))

## [1.1.0](https://github.com/deephaven/web-client-ui/compare/v1.0.0...v1.1.0) (2025-07-07)

### Bug Fixes

- DH-18906: Enable filters on constituent columns in rollups ([#2463](https://github.com/deephaven/web-client-ui/issues/2463)) ([35046d1](https://github.com/deephaven/web-client-ui/commit/35046d16dca2105a26bba732cf3b2bdf8fcb35a5))

## [1.0.0](https://github.com/deephaven/web-client-ui/compare/v0.109.0...v1.0.0) (2025-06-13)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [0.109.0](https://github.com/deephaven/web-client-ui/compare/v0.108.0...v0.109.0) (2025-05-12)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [0.108.0](https://github.com/deephaven/web-client-ui/compare/v0.107.2...v0.108.0) (2025-04-28)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [0.107.1](https://github.com/deephaven/web-client-ui/compare/v0.107.0...v0.107.1) (2025-04-10)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [0.107.0](https://github.com/deephaven/web-client-ui/compare/v0.106.4...v0.107.0) (2025-04-01)

### Features

- @deephaven/jsapi-nodejs loadDhModules() util ([#2392](https://github.com/deephaven/web-client-ui/issues/2392)) ([ee4eba5](https://github.com/deephaven/web-client-ui/commit/ee4eba5d03286c5e4a23afb8c3bb36e02912c317))

### Bug Fixes

- DH-19010: Delete closed http2 sessions from the cache ([#2400](https://github.com/deephaven/web-client-ui/issues/2400)) ([7a2e07f](https://github.com/deephaven/web-client-ui/commit/7a2e07f8ff5e769fb5724ab3755f099acbe808c4))

## [0.106.2](https://github.com/deephaven/web-client-ui/compare/v0.106.1...v0.106.2) (2025-03-07)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [0.106.0](https://github.com/deephaven/web-client-ui/compare/v0.105.0...v0.106.0) (2025-02-26)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [0.105.0](https://github.com/deephaven/web-client-ui/compare/v0.104.0...v0.105.0) (2025-02-13)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [0.104.0](https://github.com/deephaven/web-client-ui/compare/v0.103.0...v0.104.0) (2025-01-23)

### Features

- Support for log message handlers ([#2347](https://github.com/deephaven/web-client-ui/issues/2347)) ([cbab7a2](https://github.com/deephaven/web-client-ui/commit/cbab7a246ef2dc3c31abcc916c20d4442e9db45a))

## [0.103.0](https://github.com/deephaven/web-client-ui/compare/v0.102.1...v0.103.0) (2025-01-16)

### Features

- DH-18086: gRPC transport implementation for nodejs backed by http2 ([#2339](https://github.com/deephaven/web-client-ui/issues/2339)) ([3b5c7d3](https://github.com/deephaven/web-client-ui/commit/3b5c7d383797967bc34be643870dcb9236acf786))

## [0.102.0](https://github.com/deephaven/web-client-ui/compare/v0.101.0...v0.102.0) (2025-01-03)

### Features

- Removed esbuild runtime dependency ([#2327](https://github.com/deephaven/web-client-ui/issues/2327)) ([f33ab5a](https://github.com/deephaven/web-client-ui/commit/f33ab5a680ffaeba9e3c776b1117149d16d505b9))

## [0.101.0](https://github.com/deephaven/web-client-ui/compare/v0.100.0...v0.101.0) (2024-12-30)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [0.100.0](https://github.com/deephaven/web-client-ui/compare/v0.99.1...v0.100.0) (2024-12-18)

### Bug Fixes

- Swapping esbuild for esbuild-wasm to fix OS specific dependency ([#2317](https://github.com/deephaven/web-client-ui/issues/2317)) ([f37d25f](https://github.com/deephaven/web-client-ui/commit/f37d25f329e780f66e85b27e0cd0e48e70dcfef3))

## [0.99.0](https://github.com/deephaven/web-client-ui/compare/v0.98.0...v0.99.0) (2024-11-15)

**Note:** Version bump only for package @deephaven/jsapi-nodejs

## [0.98.0](https://github.com/deephaven/web-client-ui/compare/v0.97.0...v0.98.0) (2024-11-12)

### Features

- Added a 404 status check ([#2272](https://github.com/deephaven/web-client-ui/issues/2272)) ([b552282](https://github.com/deephaven/web-client-ui/commit/b5522828a3bc812e7e83440b6d52257a131ce1d2)), closes [#2271](https://github.com/deephaven/web-client-ui/issues/2271)

### Bug Fixes

- Externalized esbuild dependency (2284) ([#2285](https://github.com/deephaven/web-client-ui/issues/2285)) ([8ccab6d](https://github.com/deephaven/web-client-ui/commit/8ccab6d73eb256dd266dd35c69f5c89a4bf9cf4d)), closes [#2284](https://github.com/deephaven/web-client-ui/issues/2284)

## [0.97.0](https://github.com/deephaven/web-client-ui/compare/v0.96.1...v0.97.0) (2024-10-23)

### Features

- @deephaven/jsapi-nodejs npm package ([#2260](https://github.com/deephaven/web-client-ui/issues/2260)) ([72507d3](https://github.com/deephaven/web-client-ui/commit/72507d3e03c74a7004b1f42b48bc95b80cdbea42))
