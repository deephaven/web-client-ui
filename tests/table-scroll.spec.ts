import { test, expect, type Locator, type Page } from '@playwright/test';
import { expectCellText, getVisibleRows } from '@deephaven/playwright-grid';
import {
  waitForLoadingDone,
  openTableOption,
  openTable,
  gotoPage,
  pasteInMonaco,
  generateId,
  getGrid,
  expectGridRowCount,
  getColumnBackgroundColors,
  expectHighlightedRows,
} from './utils';

/**
 * Get the background of every row in a table, assuming the rows alternate between
 * two stripes, so rows that are scrolled out of view now can be compared later
 * @param grid Grid scrolled to the top
 * @param column Column to read
 * @param rowCount Number of rows in the table
 * @returns The colours, keyed by row
 */
async function getStripedBaseline(
  grid: Locator,
  column: string,
  rowCount: number
): Promise<Map<number, string>> {
  const colors = await getColumnBackgroundColors(grid, column);
  return new Map(
    Array.from({ length: rowCount }, (_, row) => [
      row,
      colors.get(row % 2) ?? '',
    ])
  );
}

/**
 * Wait for the grid to be scrolled to the bottom of the table
 * @param grid Grid to check
 * @param column Column to read, which must hold the row index
 * @param rowCount Number of rows in the table
 */
async function expectScrolledToBottom(
  grid: Locator,
  column: string,
  rowCount: number
): Promise<void> {
  await expectGridRowCount(grid, rowCount);
  await expect
    .poll(async () => (await getVisibleRows(grid)).at(-1))
    .toBe(rowCount - 1);
  await expectCellText(grid, column, rowCount - 1, `${rowCount - 1}`);
}

// Scroll the table by scrolling the mouse wheel, whilst moving the mouse up and down to test hovering functionality
async function scrollTableWhileMovingMouse(page: Page) {
  const gridCanvas = page.locator('.iris-grid .grid-wrapper');
  const box = await gridCanvas.boundingBox();
  if (!box) throw new Error('No bounding box found for grid canvas');

  let mouseY = box.y + 120;
  const mouseX = box.x + 20;
  const mouseStep = 40;

  const scrollDeltas = [
    1000, -600, 1600, -1200, 2000, -2000, 1000, -400, 1400, -1000,
  ];

  for (let i = 0; i < scrollDeltas.length; i += 1) {
    mouseY += i % 2 === 0 ? -mouseStep : mouseStep;
    // eslint-disable-next-line no-await-in-loop
    await page.mouse.move(mouseX, mouseY);

    let remaining = Math.abs(scrollDeltas[i]);
    const direction = Math.sign(scrollDeltas[i]);
    const scrollStep = 100;

    while (remaining > 0) {
      const step = Math.min(scrollStep, remaining);
      // eslint-disable-next-line no-await-in-loop
      await page.mouse.wheel(0, step * direction);
      remaining -= step;
    }
  }
}

test.beforeEach(async ({ page }) => {
  await gotoPage(page, '');

  // Fail quickly if console errors are detected
  page.on('console', msg => {
    if (msg.type() === 'error') {
      throw new Error(msg.text());
    }
  });
  page.on('pageerror', error => {
    throw error;
  });
});

test('scroll with keyboard shortcuts', async ({ page }) => {
  // Use simple_table for its scrollable number of rows
  await openTable(page, 'simple_table');

  const grid = getGrid(page);
  const baseline = await getStripedBaseline(grid, 'x', 100);

  // Select row 2. Move the mouse away so only the selection is highlighted, not the hovered row
  const gridCanvas = page.locator('.iris-grid .grid-wrapper');
  await gridCanvas.click({ position: { x: 10, y: 80 } });
  await waitForLoadingDone(page);
  await page.mouse.move(0, 0);
  await expectHighlightedRows(grid, 'x', baseline, [2]);

  // Down
  await page.keyboard.press('ArrowDown');
  await expectHighlightedRows(grid, 'x', baseline, [3]);

  // Up
  await page.keyboard.press('ArrowUp');
  await expectHighlightedRows(grid, 'x', baseline, [2]);

  // Page Down moves the selection and the viewport down a page
  await page.keyboard.press('PageDown');
  await expectHighlightedRows(grid, 'x', baseline, [19]);
  expect((await getVisibleRows(grid))[0]).toBe(17);
  await expectCellText(grid, 'x', 19, '19');

  // Page Up
  await page.keyboard.press('PageUp');
  await expectHighlightedRows(grid, 'x', baseline, [2]);
  expect((await getVisibleRows(grid))[0]).toBe(0);

  // End
  await page.keyboard.press('ControlOrMeta+ArrowDown');
  await expectHighlightedRows(grid, 'x', baseline, [99]);
  await expectScrolledToBottom(grid, 'x', 100);

  // Home
  await page.keyboard.press('ControlOrMeta+ArrowUp');
  await expectHighlightedRows(grid, 'x', baseline, [0]);
  expect((await getVisibleRows(grid))[0]).toBe(0);
  await expectCellText(grid, 'x', 0, '0');
});

test('scroll while moving mouse over rows', async ({ page }) => {
  // Use simple_table for its scrollable number of rows
  await openTable(page, 'simple_table');

  const gridCanvas = page.locator('.iris-grid .grid-wrapper');
  await gridCanvas.click({ position: { x: 10, y: 80 } });
  await waitForLoadingDone(page);

  await scrollTableWhileMovingMouse(page);
});

test('scroll expanded rollup while moving mouse over rows', async ({
  page,
}) => {
  // Use simple_table for its scrollable number of rows
  await openTable(page, 'simple_table');

  await test.step('Open Rollup Rows option', async () => {
    const tableOperationsMenu = page.locator(
      'data-testid=btn-iris-grid-settings-button-table'
    );
    await tableOperationsMenu.click();
    // Wait for Table Options menu to show
    await expect(page.locator('.table-sidebar')).toHaveCount(1);
    await openTableOption(page, 'Rollup Rows');

    await test.step('Rollup column', async () => {
      const yColumn = page.getByRole('button', { name: 'y', exact: true });
      expect(yColumn).toBeTruthy();
      await yColumn.dblclick();
      await waitForLoadingDone(page);
    });

    await test.step('Expand constituent with non-aggregated columns visible', async () => {
      const gridCanvas = page.locator('.iris-grid .grid-wrapper');
      await gridCanvas.click({ position: { x: 10, y: 80 } });
      await waitForLoadingDone(page);
    });

    await test.step('Scroll while moving mouse over rows', async () => {
      await scrollTableWhileMovingMouse(page);
    });
  });
});

test('stuck to bottom scroll growing table', async ({ page }) => {
  // Need to generate a new shrink grow table for each test
  const id = generateId();
  const tableName = `_${id}_shrink_grow_table`;
  const growFunction = `func_${id}`;
  const consoleInput = page.locator('.console-input');

  await pasteInMonaco(
    consoleInput,
    `${tableName}, _, ${growFunction} = create_shrink_grow_table()`
  );
  await page.keyboard.press('Enter');
  await waitForLoadingDone(page);

  // Open the newly created table
  const openButton = page.getByRole('button', { name: tableName, exact: true });
  await openButton.click();
  await waitForLoadingDone(page);

  const grid = getGrid(page);
  const gridCanvas = page.locator('.iris-grid .grid-wrapper');
  await gridCanvas.click({ position: { x: 10, y: 80 } });
  // Scroll to end of table to get stuck at bottom
  await page.mouse.wheel(0, 1000);
  await expectScrolledToBottom(grid, 'X', 50);

  // Add more rows to the table, which should stay scrolled to the bottom
  await pasteInMonaco(consoleInput, `${growFunction}()`);
  await page.keyboard.press('Enter');
  await expectScrolledToBottom(grid, 'X', 70);
});

test('stuck to bottom scroll shrinking and growing table', async ({ page }) => {
  // Need to generate a new shrink grow table for each test
  const id = generateId();
  const tableName = `_${id}_shrink_grow_table`;
  const growFunction = `grow_${id}`;
  const shrinkFunction = `shrink_${id}`;
  const consoleInput = page.locator('.console-input');

  await pasteInMonaco(
    consoleInput,
    `${tableName}, ${shrinkFunction}, ${growFunction} = create_shrink_grow_table()`
  );
  await page.keyboard.press('Enter');
  await waitForLoadingDone(page);

  // Open the newly created table
  const openButton = page.getByRole('button', { name: tableName, exact: true });
  await openButton.click();
  await waitForLoadingDone(page);

  const grid = getGrid(page);
  const gridCanvas = page.locator('.iris-grid .grid-wrapper');
  await gridCanvas.click({ position: { x: 10, y: 80 } });
  // Scroll to end of table to get stuck at bottom
  await page.mouse.wheel(0, 1000);
  await expectScrolledToBottom(grid, 'X', 50);

  // Shrink the table, which should stay scrolled to the bottom
  await pasteInMonaco(consoleInput, `${shrinkFunction}()`);
  await page.keyboard.press('Enter');
  await expectScrolledToBottom(grid, 'X', 30);

  // Add more rows to the table, which should stay scrolled to the bottom
  await pasteInMonaco(consoleInput, `${growFunction}()`);
  await page.keyboard.press('Enter');
  await expectScrolledToBottom(grid, 'X', 70);
});

test('html element has overscroll-behavior-x none to prevent browser back navigation', async ({
  page,
}) => {
  // On macOS, horizontal overscroll at the viewport level triggers the browser's
  // back/forward navigation gesture. The app must set overscroll-behavior-x: none
  // on the <html> element to prevent this when users scroll to the edge of a grid.
  await openTable(page, 'simple_table');
  await waitForLoadingDone(page);

  const htmlOverscrollX = await page.evaluate(() =>
    window
      .getComputedStyle(document.documentElement)
      .getPropertyValue('overscroll-behavior-x')
  );
  expect(htmlOverscrollX).toBe('none');
});
