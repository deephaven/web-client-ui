# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [1.37.0](https://github.com/deephaven/web-client-ui/compare/v1.36.0...v1.37.0) (2026-12-16)

**Note:** Version bump only for package @deephaven/plugin

## [1.36.0](https://github.com/deephaven/web-client-ui/compare/v1.35.0...v1.36.0) (2026-12-09)

**Note:** Version bump only for package @deephaven/plugin

## [1.35.0](https://github.com/deephaven/web-client-ui/compare/v1.34.3...v1.35.0) (2026-12-02)

**Note:** Version bump only for package @deephaven/plugin

## [1.34.3](https://github.com/deephaven/web-client-ui/compare/v1.34.2...v1.34.3) (2026-11-25)

**Note:** Version bump only for package @deephaven/plugin

## [1.34.2](https://github.com/deephaven/web-client-ui/compare/v1.34.1...v1.34.2) (2026-11-20)

**Note:** Version bump only for package @deephaven/plugin

## [1.34.1](https://github.com/deephaven/web-client-ui/compare/v1.34.0...v1.34.1) (2026-11-19)

**Note:** Version bump only for package @deephaven/plugin

## [1.34.0](https://github.com/deephaven/web-client-ui/compare/v1.33.2...v1.34.0) (2026-11-18)

**Note:** Version bump only for package @deephaven/plugin

## [1.33.1](https://github.com/deephaven/web-client-ui/compare/v1.33.0...v1.33.1) (2026-11-04)

**Note:** Version bump only for package @deephaven/plugin

## [1.33.0](https://github.com/deephaven/web-client-ui/compare/v1.32.0...v1.33.0) (2026-10-28)

**Note:** Version bump only for package @deephaven/plugin

## [1.32.0](https://github.com/deephaven/web-client-ui/compare/v1.31.0...v1.32.0) (2026-10-19)

**Note:** Version bump only for package @deephaven/plugin

## [1.31.0](https://github.com/deephaven/web-client-ui/compare/v1.30.1...v1.31.0) (2026-10-07)

### ⚠ BREAKING CHANGES

- `ChartModel.getData()` now returns
  `Partial<PlotData>[]`
  using the `PlotData` type exported from `@deephaven/chart` instead of
  plotly's `Partial<Data>[]`, and `@deephaven/chart` no longer depends on
  `@types/plotly.js`. These are just types breaking changes, there should
  be no
  runtime breaking changes with the `@deephaven/js-plugin-plotly-express`
  plugin.

  ***

### Features

- DH-23610: update plotly.js to v4.1.1 ([#2759](https://github.com/deephaven/web-client-ui/issues/2759))

## [1.30.1](https://github.com/deephaven/web-client-ui/compare/v1.30.0...v1.30.1) (2026-10-02)

**Note:** Version bump only for package @deephaven/plugin

## [1.30.0](https://github.com/deephaven/web-client-ui/compare/v1.29.1...v1.30.0) (2026-09-25)

### ⚠ BREAKING CHANGES

- `@deephaven/grid` and `@deephaven/iris-grid` are no
  longer
  installed transitively by `@deephaven/plugin`. Consumers that use the
  table
  plugin types (`TablePluginProps`, `TablePluginElement`,
  `TablePluginComponent`) must declare those packages themselves; without
  them
  the referenced types resolve to `any` under `skipLibCheck`.

### Build System

- DH-23702: make grid and iris-grid optional peers of @deephaven/plugin ([#2757](https://github.com/deephaven/web-client-ui/issues/2757)) ([6692d46](https://github.com/deephaven/web-client-ui/commit/6692d46627b09993c3b84daebe327b9f63feeb78))

## [1.29.1](https://github.com/deephaven/web-client-ui/compare/v1.29.0...v1.29.1) (2026-09-17)

**Note:** Version bump only for package @deephaven/plugin

## [1.29.0](https://github.com/deephaven/web-client-ui/compare/v1.28.1...v1.29.0) (2026-09-11)

### Features

- DH-9378: Web Keyed Selection ([#2736](https://github.com/deephaven/web-client-ui/issues/2736)) ([7d9454e](https://github.com/deephaven/web-client-ui/commit/7d9454e7257d916cd550681641a90e3656dff529))

## [1.28.1](https://github.com/deephaven/web-client-ui/compare/v1.28.0...v1.28.1) (2026-09-03)

**Note:** Version bump only for package @deephaven/plugin

## [1.28.0](https://github.com/deephaven/web-client-ui/compare/v1.27.5...v1.28.0) (2026-08-27)

**Note:** Version bump only for package @deephaven/plugin

## [1.27.5](https://github.com/deephaven/web-client-ui/compare/v1.27.4...v1.27.5) (2026-08-26)

**Note:** Version bump only for package @deephaven/plugin

## [1.27.4](https://github.com/deephaven/web-client-ui/compare/v1.27.3...v1.27.4) (2026-08-13)

**Note:** Version bump only for package @deephaven/plugin

## [1.27.3](https://github.com/deephaven/web-client-ui/compare/v1.27.2...v1.27.3) (2026-08-12)

**Note:** Version bump only for package @deephaven/plugin

## [1.27.2](https://github.com/deephaven/web-client-ui/compare/v1.27.1...v1.27.2) (2026-08-12)

**Note:** Version bump only for package @deephaven/plugin

## [1.27.0](https://github.com/deephaven/web-client-ui/compare/v1.26.1...v1.27.0) (2026-07-30)

**Note:** Version bump only for package @deephaven/plugin

## [1.26.1](https://github.com/deephaven/web-client-ui/compare/v1.26.0...v1.26.1) (2026-07-21)

**Note:** Version bump only for package @deephaven/plugin

## [1.26.0](https://github.com/deephaven/web-client-ui/compare/v1.25.0...v1.26.0) (2026-07-15)

**Note:** Version bump only for package @deephaven/plugin

## [1.25.0](https://github.com/deephaven/web-client-ui/compare/v1.24.0...v1.25.0) (2026-07-13)

**Note:** Version bump only for package @deephaven/plugin

## [1.24.0](https://github.com/deephaven/web-client-ui/compare/v1.23.0...v1.24.0) (2026-07-07)

### Bug Fixes

- DH-23018: Update PluginUtils to use the new manifest schema ([#2713](https://github.com/deephaven/web-client-ui/issues/2713)) ([13fb71c](https://github.com/deephaven/web-client-ui/commit/13fb71c4c4e119d01f153e2b5dc8a3726cdc9e83))

## [1.23.0](https://github.com/deephaven/web-client-ui/compare/v1.22.1...v1.23.0) (2026-06-25)

**Note:** Version bump only for package @deephaven/plugin

## [1.22.1](https://github.com/deephaven/web-client-ui/compare/v1.22.0...v1.22.1) (2026-06-17)

### Bug Fixes

- DH-22918: Pass ref through middleware chain, export createWidgetMiddleware helpers ([#2703](https://github.com/deephaven/web-client-ui/issues/2703)) ([0427362](https://github.com/deephaven/web-client-ui/commit/04273624d8b718cf8d743541cf32280e2c5a0652)), closes [#2688](https://github.com/deephaven/web-client-ui/issues/2688)

## [1.22.0](https://github.com/deephaven/web-client-ui/compare/v1.21.1...v1.22.0) (2026-06-10)

**Note:** Version bump only for package @deephaven/plugin

## [1.21.1](https://github.com/deephaven/web-client-ui/compare/v1.21.0...v1.21.1) (2026-06-04)

### Bug Fixes

- DH-22737: Group plugins by dependency level for parallel loading ([#2690](https://github.com/deephaven/web-client-ui/issues/2690)) ([d3474f6](https://github.com/deephaven/web-client-ui/commit/d3474f6a999115b875d54421d19f1107a1f0fe61))

## [1.21.0](https://github.com/deephaven/web-client-ui/compare/v1.20.0...v1.21.0) (2026-05-22)

**Note:** Version bump only for package @deephaven/plugin

## [1.20.0](https://github.com/deephaven/web-client-ui/compare/v1.19.0...v1.20.0) (2026-05-20)

### Features

- DH-21757: Allow widget plugins to register types as dashboard types ([#2679](https://github.com/deephaven/web-client-ui/issues/2679)) ([5028cf1](https://github.com/deephaven/web-client-ui/commit/5028cf18b41562cc1e3124385520517c4ed4c088))

## [1.19.0](https://github.com/deephaven/web-client-ui/compare/v1.18.2...v1.19.0) (2026-05-13)

### Features

- DH-21476: Middleware plugin infrastructure for widget chaining ([#2660](https://github.com/deephaven/web-client-ui/issues/2660)) ([5116dfb](https://github.com/deephaven/web-client-ui/commit/5116dfb45ae7d9f0e798528d1cd8a6147b2890a3))

## [1.18.2](https://github.com/deephaven/web-client-ui/compare/v1.18.1...v1.18.2) (2026-05-06)

**Note:** Version bump only for package @deephaven/plugin

## [1.18.1](https://github.com/deephaven/web-client-ui/compare/v1.18.0...v1.18.1) (2026-04-30)

**Note:** Version bump only for package @deephaven/plugin

## [1.18.0](https://github.com/deephaven/web-client-ui/compare/v1.17.1...v1.18.0) (2026-04-09)

**Note:** Version bump only for package @deephaven/plugin

## [1.17.1](https://github.com/deephaven/web-client-ui/compare/v1.17.0...v1.17.1) (2026-04-01)

### Bug Fixes

- Fixes for nested dashboards/deephaven.ui ([#2648](https://github.com/deephaven/web-client-ui/issues/2648)) ([282c234](https://github.com/deephaven/web-client-ui/commit/282c234d8f1e4a66edd1dad59534b342b9a061e7))

## [1.17.0](https://github.com/deephaven/web-client-ui/compare/v1.16.1...v1.17.0) (2026-03-25)

### Features

- **plugin:** add MultiPlugin type for registering multiple plugins from one module ([#2641](https://github.com/deephaven/web-client-ui/issues/2641)) ([56f8f62](https://github.com/deephaven/web-client-ui/commit/56f8f62b8a145d32fd3301de413c01a4abaa96f0))

## [1.16.1](https://github.com/deephaven/web-client-ui/compare/v1.16.0...v1.16.1) (2026-03-19)

**Note:** Version bump only for package @deephaven/plugin

## [1.16.0](https://github.com/deephaven/web-client-ui/compare/v1.15.1...v1.16.0) (2026-03-18)

**Note:** Version bump only for package @deephaven/plugin

## [1.15.1](https://github.com/deephaven/web-client-ui/compare/v1.15.0...v1.15.1) (2026-03-05)

**Note:** Version bump only for package @deephaven/plugin

## [1.15.0](https://github.com/deephaven/web-client-ui/compare/v1.14.0...v1.15.0) (2026-02-25)

**Note:** Version bump only for package @deephaven/plugin

## [1.14.0](https://github.com/deephaven/web-client-ui/compare/v1.13.0...v1.14.0) (2026-02-13)

**Note:** Version bump only for package @deephaven/plugin

## [1.13.0](https://github.com/deephaven/web-client-ui/compare/v1.12.1...v1.13.0) (2026-02-03)

**Note:** Version bump only for package @deephaven/plugin

## [1.12.1](https://github.com/deephaven/web-client-ui/compare/v1.12.0...v1.12.1) (2026-01-28)

**Note:** Version bump only for package @deephaven/plugin

## [1.12.0](https://github.com/deephaven/web-client-ui/compare/v1.11.0...v1.12.0) (2026-01-21)

**Note:** Version bump only for package @deephaven/plugin

## [1.11.0](https://github.com/deephaven/web-client-ui/compare/v1.10.3...v1.11.0) (2026-01-06)

### Bug Fixes

- DH-21144: usePersistentState flaky with React 18 ([#2590](https://github.com/deephaven/web-client-ui/issues/2590)) ([656c090](https://github.com/deephaven/web-client-ui/commit/656c090171aa5caafe5ccb4367aeabc8d9b437f3))

## [1.10.3](https://github.com/deephaven/web-client-ui/compare/v1.10.2...v1.10.3) (2025-12-11)

**Note:** Version bump only for package @deephaven/plugin

## [1.10.2](https://github.com/deephaven/web-client-ui/compare/v1.10.1...v1.10.2) (2025-12-04)

**Note:** Version bump only for package @deephaven/plugin

## [1.10.1](https://github.com/deephaven/web-client-ui/compare/v1.10.0...v1.10.1) (2025-11-27)

**Note:** Version bump only for package @deephaven/plugin

## [1.10.0](https://github.com/deephaven/web-client-ui/compare/v1.9.0...v1.10.0) (2025-11-20)

**Note:** Version bump only for package @deephaven/plugin

## [1.9.0](https://github.com/deephaven/web-client-ui/compare/v1.8.0...v1.9.0) (2025-11-12)

### Features

- DH-20769: Use new JS API in useViewportData to retrieve data ([#2557](https://github.com/deephaven/web-client-ui/issues/2557)) ([4d7c106](https://github.com/deephaven/web-client-ui/commit/4d7c106b018ba5f16b4f127170d65ed7b69129ca))

## [1.8.0](https://github.com/deephaven/web-client-ui/compare/v1.7.1...v1.8.0) (2025-10-16)

### Features

- Upgrade to React 18 ([#2527](https://github.com/deephaven/web-client-ui/issues/2527)) ([b369a51](https://github.com/deephaven/web-client-ui/commit/b369a51ee94d212641a14c6ce1f19fcc85168339))

## [1.7.1](https://github.com/deephaven/web-client-ui/compare/v1.7.0...v1.7.1) (2025-10-02)

**Note:** Version bump only for package @deephaven/plugin

## [1.7.0](https://github.com/deephaven/web-client-ui/compare/v1.6.0...v1.7.0) (2025-09-24)

**Note:** Version bump only for package @deephaven/plugin

## [1.6.0](https://github.com/deephaven/web-client-ui/compare/v1.5.3...v1.6.0) (2025-09-18)

**Note:** Version bump only for package @deephaven/plugin

## [1.5.3](https://github.com/deephaven/web-client-ui/compare/v1.5.2...v1.5.3) (2025-09-10)

**Note:** Version bump only for package @deephaven/plugin

## [1.5.2](https://github.com/deephaven/web-client-ui/compare/v1.5.1...v1.5.2) (2025-09-03)

**Note:** Version bump only for package @deephaven/plugin

## [1.5.1](https://github.com/deephaven/web-client-ui/compare/v1.5.0...v1.5.1) (2025-08-06)

**Note:** Version bump only for package @deephaven/plugin

## [1.5.0](https://github.com/deephaven/web-client-ui/compare/v1.4.0...v1.5.0) (2025-08-05)

### Features

- Added displayName to React contexts ([#2512](https://github.com/deephaven/web-client-ui/issues/2512)) ([4a9a836](https://github.com/deephaven/web-client-ui/commit/4a9a836a7eb0a681ea50492f386c1060462b16dd))

## [1.4.0](https://github.com/deephaven/web-client-ui/compare/v1.3.0...v1.4.0) (2025-07-29)

**Note:** Version bump only for package @deephaven/plugin

## [1.3.0](https://github.com/deephaven/web-client-ui/compare/v1.2.0...v1.3.0) (2025-07-23)

### Bug Fixes

- Fixing ComponentType props ([#2498](https://github.com/deephaven/web-client-ui/issues/2498)) ([8c8edd5](https://github.com/deephaven/web-client-ui/commit/8c8edd5ddca3bd94443180fb9a1b5dba4dbcce3b)), closes [#2477](https://github.com/deephaven/web-client-ui/issues/2477)

## [1.2.0](https://github.com/deephaven/web-client-ui/compare/v1.1.1...v1.2.0) (2025-07-16)

### Features

- DH-19146: ElementPlugin mapping hook ([#2477](https://github.com/deephaven/web-client-ui/issues/2477)) ([bc16dbd](https://github.com/deephaven/web-client-ui/commit/bc16dbd92d3699185768571eaea38bec973d53f6))
- Table plugin support for GridWidgetPlugin ([#2478](https://github.com/deephaven/web-client-ui/issues/2478)) ([d698759](https://github.com/deephaven/web-client-ui/commit/d698759bc75e35d36fa5f4dab876882d8328816f))

## [1.1.1](https://github.com/deephaven/web-client-ui/compare/v1.1.0...v1.1.1) (2025-07-11)

**Note:** Version bump only for package @deephaven/plugin

## [1.1.0](https://github.com/deephaven/web-client-ui/compare/v1.0.0...v1.1.0) (2025-07-07)

### Bug Fixes

- DH-18906: Enable filters on constituent columns in rollups ([#2463](https://github.com/deephaven/web-client-ui/issues/2463)) ([35046d1](https://github.com/deephaven/web-client-ui/commit/35046d16dca2105a26bba732cf3b2bdf8fcb35a5))

## [1.0.0](https://github.com/deephaven/web-client-ui/compare/v0.109.0...v1.0.0) (2025-06-13)

### Features

- Add input filter support to GridWidgetPlugin ([#2438](https://github.com/deephaven/web-client-ui/issues/2438)) ([9de971f](https://github.com/deephaven/web-client-ui/commit/9de971f433cd3b8ee9e95719f6641d3428659520))

## [0.109.0](https://github.com/deephaven/web-client-ui/compare/v0.108.0...v0.109.0) (2025-05-12)

### Features

- Add usePersistentState hook ([#2402](https://github.com/deephaven/web-client-ui/issues/2402)) ([728ad95](https://github.com/deephaven/web-client-ui/commit/728ad95fe43ea966fb47632015572b5e901228d8))
- DH-19307: External theme support ([#2425](https://github.com/deephaven/web-client-ui/issues/2425)) ([42a74ec](https://github.com/deephaven/web-client-ui/commit/42a74ec95b44891ef07e3631190d976dc690400b))

## [0.108.0](https://github.com/deephaven/web-client-ui/compare/v0.107.2...v0.108.0) (2025-04-28)

**Note:** Version bump only for package @deephaven/plugin

## [0.107.2](https://github.com/deephaven/web-client-ui/compare/v0.107.1...v0.107.2) (2025-04-21)

**Note:** Version bump only for package @deephaven/plugin

## [0.107.1](https://github.com/deephaven/web-client-ui/compare/v0.107.0...v0.107.1) (2025-04-10)

**Note:** Version bump only for package @deephaven/plugin

## [0.107.0](https://github.com/deephaven/web-client-ui/compare/v0.106.4...v0.107.0) (2025-04-01)

**Note:** Version bump only for package @deephaven/plugin

## [0.106.4](https://github.com/deephaven/web-client-ui/compare/v0.106.3...v0.106.4) (2025-03-18)

**Note:** Version bump only for package @deephaven/plugin

## [0.106.3](https://github.com/deephaven/web-client-ui/compare/v0.106.2...v0.106.3) (2025-03-12)

**Note:** Version bump only for package @deephaven/plugin

## [0.106.2](https://github.com/deephaven/web-client-ui/compare/v0.106.1...v0.106.2) (2025-03-07)

**Note:** Version bump only for package @deephaven/plugin

## [0.106.1](https://github.com/deephaven/web-client-ui/compare/v0.106.0...v0.106.1) (2025-03-03)

**Note:** Version bump only for package @deephaven/plugin

## [0.106.0](https://github.com/deephaven/web-client-ui/compare/v0.105.0...v0.106.0) (2025-02-26)

**Note:** Version bump only for package @deephaven/plugin

## [0.105.0](https://github.com/deephaven/web-client-ui/compare/v0.104.0...v0.105.0) (2025-02-13)

**Note:** Version bump only for package @deephaven/plugin

## [0.104.0](https://github.com/deephaven/web-client-ui/compare/v0.103.0...v0.104.0) (2025-01-23)

**Note:** Version bump only for package @deephaven/plugin

## [0.103.0](https://github.com/deephaven/web-client-ui/compare/v0.102.1...v0.103.0) (2025-01-16)

**Note:** Version bump only for package @deephaven/plugin

## [0.102.1](https://github.com/deephaven/web-client-ui/compare/v0.102.0...v0.102.1) (2025-01-10)

**Note:** Version bump only for package @deephaven/plugin

## [0.102.0](https://github.com/deephaven/web-client-ui/compare/v0.101.0...v0.102.0) (2025-01-03)

**Note:** Version bump only for package @deephaven/plugin

## [0.101.0](https://github.com/deephaven/web-client-ui/compare/v0.100.0...v0.101.0) (2024-12-30)

**Note:** Version bump only for package @deephaven/plugin

## [0.100.0](https://github.com/deephaven/web-client-ui/compare/v0.99.1...v0.100.0) (2024-12-18)

**Note:** Version bump only for package @deephaven/plugin

## [0.99.1](https://github.com/deephaven/web-client-ui/compare/v0.99.0...v0.99.1) (2024-11-29)

**Note:** Version bump only for package @deephaven/plugin

## [0.99.0](https://github.com/deephaven/web-client-ui/compare/v0.98.0...v0.99.0) (2024-11-15)

**Note:** Version bump only for package @deephaven/plugin

## [0.98.0](https://github.com/deephaven/web-client-ui/compare/v0.97.0...v0.98.0) (2024-11-12)

**Note:** Version bump only for package @deephaven/plugin

## [0.97.0](https://github.com/deephaven/web-client-ui/compare/v0.96.1...v0.97.0) (2024-10-23)

**Note:** Version bump only for package @deephaven/plugin

## [0.96.1](https://github.com/deephaven/web-client-ui/compare/v0.96.0...v0.96.1) (2024-10-11)

**Note:** Version bump only for package @deephaven/plugin

## [0.96.0](https://github.com/deephaven/web-client-ui/compare/v0.95.0...v0.96.0) (2024-10-04)

**Note:** Version bump only for package @deephaven/plugin

## [0.95.0](https://github.com/deephaven/web-client-ui/compare/v0.94.0...v0.95.0) (2024-09-20)

### ⚠ BREAKING CHANGES

- eslint rule will require type only imports where
  possible

### Code Refactoring

- Added consistent-type-imports eslint rule and ran --fix ([#2230](https://github.com/deephaven/web-client-ui/issues/2230)) ([2744f97](https://github.com/deephaven/web-client-ui/commit/2744f9793aeac2b70e475a725447dcba1b5f294c)), closes [#2229](https://github.com/deephaven/web-client-ui/issues/2229)

## [0.94.0](https://github.com/deephaven/web-client-ui/compare/v0.93.0...v0.94.0) (2024-09-18)

**Note:** Version bump only for package @deephaven/plugin

## [0.93.0](https://github.com/deephaven/web-client-ui/compare/v0.92.0...v0.93.0) (2024-09-12)

**Note:** Version bump only for package @deephaven/plugin

## [0.92.0](https://github.com/deephaven/web-client-ui/compare/v0.91.0...v0.92.0) (2024-09-03)

**Note:** Version bump only for package @deephaven/plugin

## [0.91.0](https://github.com/deephaven/web-client-ui/compare/v0.90.0...v0.91.0) (2024-08-23)

**Note:** Version bump only for package @deephaven/plugin

## [0.90.0](https://github.com/deephaven/web-client-ui/compare/v0.89.0...v0.90.0) (2024-08-21)

### Bug Fixes

- TablePlugin needs to know table name and selected range ([#2181](https://github.com/deephaven/web-client-ui/issues/2181)) ([0b37477](https://github.com/deephaven/web-client-ui/commit/0b3747782958dc8e432fabda89ac0bce25ac9c22)), closes [#2093](https://github.com/deephaven/web-client-ui/issues/2093)

## [0.89.0](https://github.com/deephaven/web-client-ui/compare/v0.88.0...v0.89.0) (2024-08-15)

**Note:** Version bump only for package @deephaven/plugin

## [0.88.0](https://github.com/deephaven/web-client-ui/compare/v0.87.0...v0.88.0) (2024-08-06)

**Note:** Version bump only for package @deephaven/plugin

## [0.87.0](https://github.com/deephaven/web-client-ui/compare/v0.86.1...v0.87.0) (2024-07-22)

**Note:** Version bump only for package @deephaven/plugin

## [0.86.0](https://github.com/deephaven/web-client-ui/compare/v0.85.2...v0.86.0) (2024-07-17)

**Note:** Version bump only for package @deephaven/plugin

## [0.85.2](https://github.com/deephaven/web-client-ui/compare/v0.85.1...v0.85.2) (2024-07-09)

**Note:** Version bump only for package @deephaven/plugin

## [0.85.1](https://github.com/deephaven/web-client-ui/compare/v0.85.0...v0.85.1) (2024-07-08)

**Note:** Version bump only for package @deephaven/plugin

## [0.85.0](https://github.com/deephaven/web-client-ui/compare/v0.84.0...v0.85.0) (2024-07-04)

**Note:** Version bump only for package @deephaven/plugin

## [0.84.0](https://github.com/deephaven/web-client-ui/compare/v0.83.0...v0.84.0) (2024-06-28)

**Note:** Version bump only for package @deephaven/plugin

## [0.83.0](https://github.com/deephaven/web-client-ui/compare/v0.82.0...v0.83.0) (2024-06-25)

**Note:** Version bump only for package @deephaven/plugin

## [0.82.0](https://github.com/deephaven/web-client-ui/compare/v0.81.2...v0.82.0) (2024-06-11)

**Note:** Version bump only for package @deephaven/plugin

## [0.81.2](https://github.com/deephaven/web-client-ui/compare/v0.81.1...v0.81.2) (2024-06-06)

**Note:** Version bump only for package @deephaven/plugin

## [0.81.1](https://github.com/deephaven/web-client-ui/compare/v0.81.0...v0.81.1) (2024-06-04)

**Note:** Version bump only for package @deephaven/plugin

## [0.81.0](https://github.com/deephaven/web-client-ui/compare/v0.80.1...v0.81.0) (2024-06-04)

**Note:** Version bump only for package @deephaven/plugin

## [0.80.1](https://github.com/deephaven/web-client-ui/compare/v0.80.0...v0.80.1) (2024-06-04)

**Note:** Version bump only for package @deephaven/plugin

# [0.80.0](https://github.com/deephaven/web-client-ui/compare/v0.79.0...v0.80.0) (2024-06-03)

**Note:** Version bump only for package @deephaven/plugin

# [0.79.0](https://github.com/deephaven/web-client-ui/compare/v0.78.0...v0.79.0) (2024-05-24)

**Note:** Version bump only for package @deephaven/plugin

# [0.78.0](https://github.com/deephaven/web-client-ui/compare/v0.77.0...v0.78.0) (2024-05-16)

### Features

- Add JS Plugin Information ([#2002](https://github.com/deephaven/web-client-ui/issues/2002)) ([6ff378c](https://github.com/deephaven/web-client-ui/commit/6ff378cf5c47382e5e7d48e086c5554c4ea4560f))

# [0.77.0](https://github.com/deephaven/web-client-ui/compare/v0.76.0...v0.77.0) (2024-05-07)

**Note:** Version bump only for package @deephaven/plugin

# [0.76.0](https://github.com/deephaven/web-client-ui/compare/v0.75.1...v0.76.0) (2024-05-03)

**Note:** Version bump only for package @deephaven/plugin

## [0.75.1](https://github.com/deephaven/web-client-ui/compare/v0.75.0...v0.75.1) (2024-05-02)

**Note:** Version bump only for package @deephaven/plugin

# [0.75.0](https://github.com/deephaven/web-client-ui/compare/v0.74.0...v0.75.0) (2024-05-01)

**Note:** Version bump only for package @deephaven/plugin

# [0.74.0](https://github.com/deephaven/web-client-ui/compare/v0.73.0...v0.74.0) (2024-04-24)

### Features

- Add DashboardPlugin support to embed-widget ([#1950](https://github.com/deephaven/web-client-ui/issues/1950)) ([27fc8bd](https://github.com/deephaven/web-client-ui/commit/27fc8bd49debf7b37fed9e91cbaf784c9ebb9347))

# [0.73.0](https://github.com/deephaven/web-client-ui/compare/v0.72.0...v0.73.0) (2024-04-19)

**Note:** Version bump only for package @deephaven/plugin

# [0.72.0](https://github.com/deephaven/web-client-ui/compare/v0.71.0...v0.72.0) (2024-04-04)

**Note:** Version bump only for package @deephaven/plugin

# [0.71.0](https://github.com/deephaven/web-client-ui/compare/v0.70.0...v0.71.0) (2024-03-28)

**Note:** Version bump only for package @deephaven/plugin

# [0.70.0](https://github.com/deephaven/web-client-ui/compare/v0.69.1...v0.70.0) (2024-03-22)

**Note:** Version bump only for package @deephaven/plugin

# [0.69.0](https://github.com/deephaven/web-client-ui/compare/v0.68.0...v0.69.0) (2024-03-15)

**Note:** Version bump only for package @deephaven/plugin

# [0.68.0](https://github.com/deephaven/web-client-ui/compare/v0.67.0...v0.68.0) (2024-03-08)

**Note:** Version bump only for package @deephaven/plugin

# [0.67.0](https://github.com/deephaven/web-client-ui/compare/v0.66.1...v0.67.0) (2024-03-04)

### Features

- Plugin loader should prioritize new plugin format, when available ([#1846](https://github.com/deephaven/web-client-ui/issues/1846)) ([c6ef5b3](https://github.com/deephaven/web-client-ui/commit/c6ef5b37efbbea6cd8b8a8fd3597b99827d59284))

## [0.66.1](https://github.com/deephaven/web-client-ui/compare/v0.66.0...v0.66.1) (2024-02-28)

**Note:** Version bump only for package @deephaven/plugin

# [0.66.0](https://github.com/deephaven/web-client-ui/compare/v0.65.0...v0.66.0) (2024-02-27)

**Note:** Version bump only for package @deephaven/plugin

# [0.65.0](https://github.com/deephaven/web-client-ui/compare/v0.64.0...v0.65.0) (2024-02-20)

**Note:** Version bump only for package @deephaven/plugin

# [0.64.0](https://github.com/deephaven/web-client-ui/compare/v0.63.0...v0.64.0) (2024-02-15)

**Note:** Version bump only for package @deephaven/plugin

# [0.63.0](https://github.com/deephaven/web-client-ui/compare/v0.62.0...v0.63.0) (2024-02-08)

**Note:** Version bump only for package @deephaven/plugin

# [0.62.0](https://github.com/deephaven/web-client-ui/compare/v0.61.1...v0.62.0) (2024-02-05)

### Features

- Add ObjectFetcher context and useObjectFetcher hook ([#1753](https://github.com/deephaven/web-client-ui/issues/1753)) ([2cd46ce](https://github.com/deephaven/web-client-ui/commit/2cd46ce2d5107553d3f91933294638a5fb183245))

### BREAKING CHANGES

- - `useConnection` is moved from `jsapi-components` package to
    `app-utils` package

* Should only be used at the app level, as there could be multiple
  connections
* `WidgetDefinition` has been renamed to `WidgetDescriptor`

## [0.61.1](https://github.com/deephaven/web-client-ui/compare/v0.61.0...v0.61.1) (2024-02-02)

### Bug Fixes

- Made some plugin types generic ([#1769](https://github.com/deephaven/web-client-ui/issues/1769)) ([ac40c6f](https://github.com/deephaven/web-client-ui/commit/ac40c6f4c0e75c34689c964c2614017d50e74d74)), closes [#1759](https://github.com/deephaven/web-client-ui/issues/1759)

# [0.61.0](https://github.com/deephaven/web-client-ui/compare/v0.60.0...v0.61.0) (2024-02-01)

### Bug Fixes

- Made WidgetComponentProps generic ([#1760](https://github.com/deephaven/web-client-ui/issues/1760)) ([8cb0a10](https://github.com/deephaven/web-client-ui/commit/8cb0a10f796978fdf364c5f046ac60bf32eae6f5)), closes [#1759](https://github.com/deephaven/web-client-ui/issues/1759)

# [0.60.0](https://github.com/deephaven/web-client-ui/compare/v0.59.0...v0.60.0) (2024-01-26)

**Note:** Version bump only for package @deephaven/plugin

# [0.59.0](https://github.com/deephaven/web-client-ui/compare/v0.58.0...v0.59.0) (2024-01-17)

**Note:** Version bump only for package @deephaven/plugin

# [0.58.0](https://github.com/deephaven/web-client-ui/compare/v0.57.1...v0.58.0) (2023-12-22)

**Note:** Version bump only for package @deephaven/plugin

## [0.57.1](https://github.com/deephaven/web-client-ui/compare/v0.57.0...v0.57.1) (2023-12-14)

**Note:** Version bump only for package @deephaven/plugin

# [0.57.0](https://github.com/deephaven/web-client-ui/compare/v0.56.0...v0.57.0) (2023-12-13)

**Note:** Version bump only for package @deephaven/plugin

# [0.56.0](https://github.com/deephaven/web-client-ui/compare/v0.55.0...v0.56.0) (2023-12-11)

### Features

- Add embed-widget ([#1668](https://github.com/deephaven/web-client-ui/issues/1668)) ([1b06675](https://github.com/deephaven/web-client-ui/commit/1b06675e54b3dd4802078f9904408b691619611f)), closes [#1629](https://github.com/deephaven/web-client-ui/issues/1629)
- Theme Selector ([#1661](https://github.com/deephaven/web-client-ui/issues/1661)) ([5e2be64](https://github.com/deephaven/web-client-ui/commit/5e2be64bfa93c5aff8aa936d3de476eccde0a6e7)), closes [#1660](https://github.com/deephaven/web-client-ui/issues/1660)

# [0.55.0](https://github.com/deephaven/web-client-ui/compare/v0.54.0...v0.55.0) (2023-11-20)

### Bug Fixes

- Changes for Deephaven UI embedding widget plugins ([#1644](https://github.com/deephaven/web-client-ui/issues/1644)) ([b6eeb30](https://github.com/deephaven/web-client-ui/commit/b6eeb309e8e55522d99c1528958bd0c7674e2d0f))

# [0.54.0](https://github.com/deephaven/web-client-ui/compare/v0.53.0...v0.54.0) (2023-11-10)

### Features

- Add `LayoutManagerContext` and `useLayoutManager` ([#1625](https://github.com/deephaven/web-client-ui/issues/1625)) ([0a6965a](https://github.com/deephaven/web-client-ui/commit/0a6965a41953470cb032ef44d93497fa438783e4))

# [0.53.0](https://github.com/deephaven/web-client-ui/compare/v0.52.0...v0.53.0) (2023-11-03)

**Note:** Version bump only for package @deephaven/plugin

# [0.52.0](https://github.com/deephaven/web-client-ui/compare/v0.51.0...v0.52.0) (2023-10-27)

**Note:** Version bump only for package @deephaven/plugin

# [0.51.0](https://github.com/deephaven/web-client-ui/compare/v0.50.0...v0.51.0) (2023-10-24)

### Bug Fixes

- Remove @deephaven/app-utils from @deephaven/dashboard-core-plugins dependency list ([#1596](https://github.com/deephaven/web-client-ui/issues/1596)) ([7b59763](https://github.com/deephaven/web-client-ui/commit/7b59763d528a95eaca32e4c9607c50d447215798)), closes [#1593](https://github.com/deephaven/web-client-ui/issues/1593)

### Features

- Widget plugins ([#1564](https://github.com/deephaven/web-client-ui/issues/1564)) ([94cc82c](https://github.com/deephaven/web-client-ui/commit/94cc82c379103326669d477ae96ec253041f2967)), closes [#1455](https://github.com/deephaven/web-client-ui/issues/1455) [#1167](https://github.com/deephaven/web-client-ui/issues/1167)

### BREAKING CHANGES

- - `usePlugins` and `PluginsContext` were moved from
    `@deephaven/app-utils` to `@deephaven/plugin`.

* `useLoadTablePlugin` was moved from `@deephaven/app-utils` to
  `@deephaven/dashboard-core-plugins`.
* `useConnection` and `ConnectionContext` were moved from
  `@deephaven/app-utils` to `@deephaven/jsapi-components`.
* `DeephavenPluginModuleMap` was removed from `@deephaven/redux`. Use
  `PluginModuleMap` from `@deephaven/plugin` instead.

# [0.50.0](https://github.com/deephaven/web-client-ui/compare/v0.49.1...v0.50.0) (2023-10-13)

### Features

- Theme Plugin Loading ([#1524](https://github.com/deephaven/web-client-ui/issues/1524)) ([a9541b1](https://github.com/deephaven/web-client-ui/commit/a9541b108f1d998bb2713e70642f5a54aaf8bd97)), closes [#1a171](https://github.com/deephaven/web-client-ui/issues/1a171) [#4c7](https://github.com/deephaven/web-client-ui/issues/4c7) [#1a171](https://github.com/deephaven/web-client-ui/issues/1a171) [#4c7](https://github.com/deephaven/web-client-ui/issues/4c7) [#4c7](https://github.com/deephaven/web-client-ui/issues/4c7) [#1530](https://github.com/deephaven/web-client-ui/issues/1530)

## [0.49.1](https://github.com/deephaven/web-client-ui/compare/v0.49.0...v0.49.1) (2023-09-27)

**Note:** Version bump only for package @deephaven/plugin

# [0.49.0](https://github.com/deephaven/web-client-ui/compare/v0.48.0...v0.49.0) (2023-09-15)

### Bug Fixes

- Plugin peer dependencies do not get versions from lerna ([#1517](https://github.com/deephaven/web-client-ui/issues/1517)) ([322f6ff](https://github.com/deephaven/web-client-ui/commit/322f6ff7d2ef949774bab61527e5e1c32f344da6))

# [0.48.0](https://github.com/deephaven/web-client-ui/compare/v0.47.0...v0.48.0) (2023-09-12)

**Note:** Version bump only for package @deephaven/plugin

# [0.47.0](https://github.com/deephaven/web-client-ui/compare/v0.46.1...v0.47.0) (2023-09-08)

### Features

- Consolidate and normalize plugin types ([#1456](https://github.com/deephaven/web-client-ui/issues/1456)) ([43a782d](https://github.com/deephaven/web-client-ui/commit/43a782dd3ebf582b18e155fdbc313176b0bf0f84)), closes [#1454](https://github.com/deephaven/web-client-ui/issues/1454) [#1451](https://github.com/deephaven/web-client-ui/issues/1451)
