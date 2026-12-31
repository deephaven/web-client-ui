# AGENTS.md

This file provides guidance to agents when working with code in this repository.

## Repo shape

Lerna + npm workspaces monorepo with ~38 packages under `packages/*`. Nx is used only for build caching (see `nx.json`). Node 24 / npm 11 (`.nvmrc`). Most packages are libraries built with Babel (which also copies their plain CSS to `dist/` via `--copy-files`); the four apps (`code-studio`, `embed-widget`, `embed-chart`, `embed-grid`) are built with Vite.

The web UI does not work standalone — it requires a `deephaven-core` server on port 10000 (override with `VITE_PROXY_URL` in `packages/<app>/.env.local`). For E2E, core must run with anonymous auth and `-Ddeephaven.application.dir=tests/docker-scripts/data/app.d` (see README's E2E section).

## Common commands

- `npm start` — build icons, then watch types and start dev servers (`code-studio` on :4000, `embed-widget` on :4010).
- `npm run start:app` / `npm run start:embed-widget` — start a single dev server.
- `npm run build` — full prod build: `build:necessary` → `types` → `build:packages` → `build:apps`. Always builds `@deephaven/icons` first because it generates SVGs other packages consume.
- `npm run types` / `npm run watch:types` — `tsc --build` using project references. Top-level packages must be listed in the root `tsconfig.json` references for type emit to work.
- `npm test` — Jest watch mode, filtered to files changed since `origin/main`. Press `p` to filter by name, `Shift+P` to toggle the `eslint`/`stylelint` jest projects.
- `npm run test:unit` — runs `build:necessary`, then all unit tests across every package's `jest.config.cjs`.
- `npm run test:lint` — runs ESLint and Stylelint as jest projects via `jest-runner-eslint` / `jest-runner-stylelint`. Faster than `lint:packages` when narrowed (`-- --changedSince origin/main`).
- Single test: `npm run test:unit -- <pattern>` (matches filename or test name), or `npm run test:debug <pattern>` to attach a debugger.
- `npm run e2e` / `npm run e2e:headed` — Playwright; requires `localhost:4000/ide/` reachable and core running. `npm run e2e:docker` builds a prod image and runs everything in docker. Snapshots are Linux-only — update CI snapshots with `npm run e2e:update-ci-snapshots`.
- `npm run docs` — build each package's `docs/` folder into `build/docs` for publishing. A fenced block with the info string `{autodoc} SymbolName` is replaced with API reference generated from the JSDoc of that package export (see `scripts/build-docs.mjs`).
- `DH_LOG_LEVEL=4 npm test` — enable `@deephaven/log` output in tests (suppressed by default in `jest.setup.ts`).

## Running the UI in an agent session

Use this to try a UI change by hand. In cloud sessions, `.github/workflows/copilot-setup-steps.yml` has already run `npm ci` and `build:necessary` and installed the Playwright browsers, and Docker is available. Start both servers as background processes and leave them running while you iterate:

```
docker compose -f tests/docker-scripts/docker-compose.yml \
  -f tests/docker-scripts/docker-compose.agent.yml up -d --wait dhc-server
npm run start:app
```

- The first command starts `deephaven-core` (`ghcr.io/deephaven/server:edge`) on `localhost:10000`, with anonymous auth and the E2E app.d data.
- `npm run start:app` starts the Vite dev server for `code-studio` on `:4000`, proxying the JS API to `VITE_PROXY_URL`. It resolves `@deephaven/*` packages from source, so edits hot-reload without `npm run types` or `build:packages`.
- Open `http://localhost:4000/ide/` with the Playwright browser tools to interact, take screenshots, and read console errors.
- Run `docker logs dhc-server` to see core-side errors. When finished, run the same `docker compose` files with `down`.
- E2E runs use the production build instead of the dev server; see `.github/instructions/playwright.instructions.md`.

On a developer machine, `:10000` is often taken by the developer's own core (which may require a login), and the `dhc-server` container name by another worktree. Don't stop or reuse those; start a separate anonymous core and point the dev server at it. Process env overrides the app's `.env` files:

```
export DHC_HOST_PORT=10002 DHC_CONTAINER_NAME=dhc-server-10002
docker compose -p dhc-10002 -f tests/docker-scripts/docker-compose.yml \
  -f tests/docker-scripts/docker-compose.agent.yml up -d --wait dhc-server
VITE_PROXY_URL=http://localhost:10002 PORT=4002 npm run start:app
# when finished
docker compose -p dhc-10002 -f tests/docker-scripts/docker-compose.yml \
  -f tests/docker-scripts/docker-compose.agent.yml down
```

### In a Dev Container session

Sessions started with **Use Dev Container** run in [.devcontainer](.devcontainer/README.md), where `npm ci` and `build:necessary` have already run. There's no Docker, so ignore the `docker compose` commands above:

- Core is already running at `http://dhc-server:10000`, and `VITE_PROXY_URL` points to it. Just run `npm run start:app`.
- Ports aren't forwarded, so browser tools outside the container can't open `localhost:4000`. Drive the UI with Playwright from the container instead, e.g. a Node script using `chromium` from `@playwright/test`.
- For E2E runs, stop the dev server, run `VITE_PLAYWRIGHT_CSS=1 npm run build`, then `npm run e2e -- --config=playwright-ci.config.ts --project=chromium --workers=2 <spec>`. The image matches CI's, so screenshots compare against the committed snapshots. More workers overload the single core.
- `.devcontainer/`, `.vscode/`, and the shared `.git` folder apart from objects, refs and reflogs are read-only. Git commands that save config, such as `git push -u`, print `could not write config file` but otherwise succeed. Push with `git push origin HEAD`. Deleting refs (`git branch -d`, `git fetch --prune`) fails; leave that to the user.

## Architecture

- **App entry points** all live in `packages/code-studio` (main UI), `packages/embed-widget` (single-widget embed), `packages/embed-chart`, `packages/embed-grid`. `code-studio` depends on nearly every other package and is the fastest way to see end-to-end effects.
- **Rendering / layout stack:** `golden-layout` (low-level panel framework) → `dashboard` (panel state + APIs) → `dashboard-core-plugins` (concrete panel types: chart, grid, console, filter, linker) → `code-studio` wires plugins into the app shell. Plugins are registered via `@deephaven/plugin`.
- **Data grids:** `grid` is a generic high-performance canvas grid; `iris-grid` is the Deephaven-aware grid that knows about the JS API (filters, totals rows, snapshots, etc.). `iris-grid` depends on `grid`.
- **JS API integration:** `jsapi-types` (TypeScript types for the API delivered by core), `jsapi-shim` (re-exports the runtime API loaded from core), `jsapi-bootstrap` (React context + hooks like `useApi`, `useObjectFetcher`, `useWidget` that gate UI on API readiness), `jsapi-components` (React components that consume the API), `jsapi-utils` (framework-free helpers), `jsapi-nodejs` (Node loader for using the API server-side).
- **State:** `redux` package owns the root store, reducer registry, middleware, and selectors. Other packages register reducers via `reducerRegistry`. `react-hooks` and `jsapi-bootstrap` provide React-side primitives.
- **UI primitives:** `components` is the design system. It re-exports a curated subset of `@adobe/react-spectrum` from `components/src/spectrum` — the rest of the codebase **must not** import `@adobe/react-spectrum` directly (enforced by `no-restricted-imports` in the root ESLint config). Inside `components`, only `src/spectrum/**` and `src/theme/**` may import the spectrum package.
- **No self-imports:** the same ESLint rule forbids a package from importing its own `@deephaven/<name>` alias — use relative paths within a package.

## Test wiring

- Unit tests resolve workspace packages from source via Jest `moduleNameMapper` (`^@deephaven/(?!icons|jsapi-types)(.*)$ → packages/$1/src`), so you don't need to rebuild dependencies between edits. `icons` and `jsapi-types` are exceptions and ship pre-built.
- Each package has a thin `jest.config.cjs` that extends `jest.config.base.cjs`. Tests run under `jsdom` with `jest.setup.ts` mocking `matchMedia`, `ResizeObserver`, `IntersectionObserver`, fonts, etc.
- The "dh-core" JS API is mocked globally via `__mocks__/dh-core` — most tests that touch the API use `@deephaven/test-utils` helpers and the mock proxy pattern (`TestUtils.createMockProxy<T>()`).

## Conventions

- **Conventional Commits are required for PR titles** (enforced by `conventional-pr-check.yml`). Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. Breaking changes use a `BREAKING CHANGE:` footer in the PR description — **do not** use the `!` shorthand.
- Lerna versioning is conventional-commits driven; release notes and CHANGELOGs are generated automatically.
- ESLint extends Airbnb + React; Prettier and Stylelint are wired through `@deephaven/prettier-config` and `@deephaven/stylelint-config`. Run `npm run test:lint` rather than calling eslint/stylelint directly so caching works.
- New packages: copy `embed-widget` for an app, `components` for a library, then add to root `tsconfig.json` references if it needs to participate in `npm run types`.
- Design docs in `plans/` and package `docs/` ship with the PR that implements them. Before requesting review, update them to describe the final implementation, not earlier designs.

### Styles

- Styles are plain CSS with native nesting. Shared design tokens (`--dh-spacer-*`, `--dh-border-radius`, `--dh-transition*`, `--dh-font-*`, `--dh-z-index-*`, `--dh-input-*`, `--dh-btn-*`, …) are defined in `packages/components/styles/BaseStyleSheet.css`, theme colors are `--dh-color-*`. Use them instead of hard-coded values.
- A value used once in a file can stay hard-coded. A value used more than once in a file becomes a custom property.
- Constants local to a component are custom properties declared on the component's root selector, not `:root`. Only tokens shared across components go on `:root`, prefixed `--dh-`.
- Packages ship CSS as written (Babel copies it to `dist/`). The apps' Vite builds minify CSS with Lightning CSS (`build.cssMinify`), which also adds prefixes and lowers syntax only as needed for the browserslist targets (`build.cssTarget`).
- Do not combine the `font` shorthand with `font-feature-settings` or `font-variant-*` in one rule: Lightning CSS moves the shorthand after them, and the shorthand resets them. Use longhands instead.

### Code Commenting Rules

- **No redundant comments:** Do not repeat the code syntax or describe what a line physically changes.
- **Describe current functionality:** Do not describe previous bugs in production code.
- **Comment the "why":** Explain the underlying business logic, non-obvious constraints, or the specific problem the code is solving if necessary.
- **Keep it functional:** Assume the developer reading the code already understands the programming language and general architecture of the application. Only comment when necessary.

## Task-specific policies

- Fixing a flaky Playwright test (issues labeled `auto-investigate`): see `.github/instructions/playwright.instructions.md`.
- Cherry-picking changes from `main` into a `release/*` branch: see `.github/skills/release-backport/SKILL.md`.
