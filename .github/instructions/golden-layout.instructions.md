---
applyTo: 'packages/golden-layout/**'
---

# golden-layout changes

`packages/golden-layout` is excluded from ESLint (`ignorePatterns` in `.eslintrc.js`), so `npm run test:lint` does not check it. Validate with `npm run types` and Prettier.

## How layout changes reach the dashboard

- Tree changes bubble `stateChanged` up to the `LayoutManager`, batched to the next animation frame (`AbstractContentItem._scheduleEventPropagationToLayoutManager`). Maximise/minimise also emit it directly.
- `DashboardLayout` in `packages/dashboard` dehydrates `layout.toConfig()` on every `stateChanged` and persists it. Any intermediate state that emits `stateChanged` (mid-drag, a temporary minimise) can be saved and shown to the user as an unsaved change.
- So for drag/drop, tree manipulation, or maximise changes, also run the `dashboard` unit tests, not just golden-layout's.

## Edge-case checklist for drag/drop and tree manipulation

Each of these has been a real bug found in review. Check every one that your change could reach, and add a regression test that fails without the fix:

- **Maximised stacks.** Picking up a tab from a maximised stack minimises it, which removes the `__glMaximised` id and emits `stateChanged`. Elements move when that happens, so measure positions (e.g. the grab offset) before toggling.
- **Dropping into its own subtree.** If the dragged item stays in the tree during a drag, its descendant stacks are still drop targets. Dropping a row/column into one of its own stacks creates a cycle, so exclude the dragged item and its descendants.
- **Cascading removal.** `removeChild` on a closable container that becomes empty removes that container from its parent too, recursively. Removing the dragged item can therefore remove the drop target or one of its ancestors before `_$onDrop` runs.
- **Visibility.** A `Stack` hides inactive children and shows the active one, but `RowOrColumn`/`Root` `addChild` does not call `_$show`. Moving the active item of a multi-tab stack to a root edge or a split can leave it hidden.
- **Drop index in the same stack.** Removing a tab from the stack it's dropped into shifts the indices after it. Recompute the drop index from where the indicator actually is at drop time, not from state captured earlier in the drag. Header tab-strip autoscroll moves the drop position during the drag.
- **Items changing mid-drag.** A panel can be closed (e.g. `PanelEvent.CLOSE`) before mouseup, leaving a stale `parent` reference.
- **Drags with no original parent.** Drags started from `createDragSource`/`createDragSourceFromEvent` (e.g. the Controls menu) have no original position to return to. A component that has never been shown (e.g. one that hosts Monaco) must be attached to the DOM before it is shown.

## Tests

- Unit tests live in `src/__tests__` (`drag.test.ts`, `tree-manipulation.test.ts`, `maximise-tree-manipulation.test.ts`, …). `DragListener` only starts a drag after the pointer moves more than 10px, so move far enough in drag tests, or the test passes without ever dragging.
- `tests/golden-layout.spec.ts` covers drag/drop end to end and has screenshot snapshots; update them with the CI snapshot command in `AGENTS.md` if the drag visuals change.
