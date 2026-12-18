# @deephaven/playwright-grid

Playwright helpers for testing the Deephaven grid.

The grid renders to a canvas, so its contents are not in the DOM. `@deephaven/grid`
can describe its viewport on request, rendering an element per visible cell into
its canvas fallback content. This package drives that on demand snapshot, which
lets tests look up cells by column header name and click them by their real
on-screen position.

## Usage

```ts
import { test } from '@playwright/test';
import {
  clickCell,
  clickColumnHeader,
  expectCellText,
  waitForGrid,
} from '@deephaven/playwright-grid';

test('sorts by timestamp', async ({ page }) => {
  const grid = page.locator('.iris-grid');

  await waitForGrid(grid);
  await expectCellText(grid, 'Timestamp', 0, '2021-01-01T00:00:00.000 UTC');

  // Columns can be referenced by header text or by visible index
  await clickCell(grid, 'Timestamp', 5, { modifiers: ['Shift'] });
  await clickColumnHeader(grid, 'Timestamp');
});
```

Every helper accepts a locator for the grid canvas or any element containing it.

Columns and rows are addressed by _visible_ index, i.e. what is currently on
screen. Anything outside of the viewport is not addressable, so scroll it into
view first.

Column header groups are addressed by name, and optionally by `depth`, which is
1 for the row of groups directly above the bottom level headers.

Each helper turns the grid's accessibility snapshot on before it reads. Once on,
the grid keeps the snapshot in sync with the viewport, so a helper never reports
a viewport the grid has already scrolled away from. Helpers can be called
concurrently, e.g. with `Promise.all`.

Check which cells are selected with `getSelectedCells` or `getSelectedRows`, and
where the cursor is with `getCursorCell`. These only cover the viewport, so use
`getGridDescription` for the size of the whole selection.

```ts
await clickCell(grid, 'Key', 1);
await clickCell(grid, 'Key', 3, { modifiers: ['Shift'] });
await expect.poll(() => getSelectedRows(grid)).toEqual([1, 2, 3]);
```

The snapshot describes text, positions, and selection, not colours. To check
something only shown by colour, such as formatting or a hover highlight, read the
canvas pixels with `getCellBackgroundColor` or `getCanvasColor` and compare them
against colours read before the change, rather than hard coding theme colours.

```ts
const before = await getCellBackgroundColor(grid, 'Key', 5);
await clickCell(grid, 'Key', 0);
await page.mouse.move(0, 0); // Leave out the row hover highlight
expect(await getCellBackgroundColor(grid, 'Key', 5)).not.toBe(before);
```

## API

| Function                                         | Description                                                                 |
| ------------------------------------------------ | --------------------------------------------------------------------------- |
| `waitForGrid(grid)`                              | Wait until the grid has rendered and its contents can be read               |
| `getGridDescription(grid)`                       | The grid's description of its size, selection, and viewport                 |
| `getColumnHeaderNames(grid)`                     | The text of every bottom level column header in the viewport                |
| `getColumnHeaderGroupNames(grid, options?)`      | The text of every column header group in the viewport, top to bottom        |
| `getColumnHeaderGroupRect(grid, name, options?)` | The bounds of a column header group, relative to the top left of the canvas |
| `clickColumnHeaderGroup(grid, name, options?)`   | Click the centre of a column header group                                   |
| `getVisibleRows(grid)`                           | The visible row indexes in the viewport                                     |
| `getSelectedCells(grid)`                         | The selected cells in the viewport, by visible column and row index         |
| `getSelectedRows(grid)`                          | The rows in the viewport with at least one selected cell                    |
| `getCursorCell(grid)`                            | The cell the cursor is on, whether or not it is selected                    |
| `getCellText(grid, column, row)`                 | The text rendered in a cell                                                 |
| `getColumnCellTexts(grid, column)`               | The text of every cell in a column in the viewport, top to bottom           |
| `getCellRect(grid, column, row)`                 | The bounds of a cell, relative to the top left of the canvas                |
| `getCellLocation(grid, column, row)`             | The centre of a cell in page coordinates, for `page.mouse` actions          |
| `getCellBackgroundColor(grid, column, row)`      | The background colour painted in a cell, read from the canvas pixels        |
| `getCanvasColor(grid, x, y)`                     | The colour painted at a point, relative to the top left of the canvas       |
| `clickCell(grid, column, row, options?)`         | Click the centre of a cell                                                  |
| `getColumnHeaderText(grid, column)`              | The text of a column header                                                 |
| `clickColumnHeader(grid, column, options?)`      | Click the centre of a column header                                         |
| `expectCellText(grid, column, row, text)`        | Assert a cell's text, retrying until it matches                             |
| `expectColumnCellTexts(grid, column, texts)`     | Assert the first cells of a column, retrying until they match               |
| `expectColumnHeaderNames(grid, names)`           | Assert the visible column headers, retrying until they match                |
