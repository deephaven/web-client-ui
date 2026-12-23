import { test, expect, type Page } from '@playwright/test';
import {
  expectColumnCellTexts,
  expectColumnHeaderNames,
  getColumnHeaderNames,
} from '@deephaven/playwright-grid';
import {
  waitForLoadingDone,
  openTable,
  expectContextMenus,
  gotoPage,
  getGrid,
  expectGridRowCount,
  getColumnBackgroundColors,
  expectHighlightedRows,
} from './utils';

const ALL_COLUMNS = [
  'String',
  'Int',
  'Long',
  'Float',
  'Double',
  'Bool',
  'Char',
  'Short',
  'BigDec',
  'BigInt',
  'Byte',
];

/** The String column of all_types, top to bottom */
const STRINGS = [
  'null',
  'a999',
  'a2997',
  'a999',
  'a4995',
  'a999',
  'a6993',
  'a999',
  'a8991',
  'a999',
  'a10989',
  'null',
];

const STRINGS_ASCENDING = [
  'null',
  'null',
  'a10989',
  'a12987',
  'a14985',
  'a16983',
  'a18981',
  'a2997',
  'a4995',
  'a6993',
  'a8991',
  'a999',
];

const STRINGS_DESCENDING = [
  ...Array(9).fill('a999'),
  'a8991',
  'a6993',
  'a4995',
  'a2997',
  'a18981',
];

/** The 9 rows of all_types where String is a999, in table order */
const A999_INTS = [
  '999',
  '4,995',
  '8,991',
  '12,987',
  '16,983',
  '24,975',
  '28,971',
  '32,967',
  '36,963',
];

async function openAdvancedFilters(page: Page) {
  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });
  await page.getByRole('button', { name: 'Advanced Filters' }).click();
}

async function moveMouseAwayFromTable(page: Page) {
  await page.mouse.move(0, 0);
  await page.mouse.click(0, 0);
}

test.beforeEach(async ({ page }) => {
  await gotoPage(page, '');
  await openTable(page, 'all_types');

  const tableOperationsMenu = page.locator(
    'data-testid=btn-iris-grid-settings-button-table'
  );
  await tableOperationsMenu.click();

  // Wait for the Table Options menu to finish sliding in, as it resizes the
  // grid when it settles
  const sidebar = page.locator('.table-sidebar');
  await expect(sidebar).toHaveCount(1);
  await expect(sidebar).toHaveClass(/slide-left-enter-done/);
});

test('toggle column visibility', async ({ page }) => {
  const grid = getGrid(page);
  await expectColumnHeaderNames(grid, ALL_COLUMNS);

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });

  await page.getByRole('button', { name: 'Hide Column' }).click();
  await expectColumnHeaderNames(grid, ALL_COLUMNS.slice(1));
  await expectColumnCellTexts(grid, 'Int', ['', '999', '2,997']);

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });

  await page.getByRole('button', { name: 'Show All Columns' }).click();
  await expectColumnHeaderNames(grid, ALL_COLUMNS);
  await expectColumnCellTexts(grid, 'String', STRINGS);
});

test('quick filter and clear', async ({ page }) => {
  const grid = getGrid(page);

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });

  await page.getByRole('button', { name: 'Quick Filters' }).click();
  await page.keyboard.type('a999');

  await waitForLoadingDone(page);
  await expectGridRowCount(grid, 9);
  await expectColumnCellTexts(grid, 'String', Array(9).fill('a999'));
  await expectColumnCellTexts(grid, 'Int', A999_INTS);

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });

  await page.getByRole('button', { name: 'Clear Column Filter' }).click();

  await page
    .locator('.iris-grid .grid-wrapper')
    .hover({ position: { x: 20, y: 20 } });
  await page.mouse.wheel(0, -100);

  await waitForLoadingDone(page);
  await expectGridRowCount(grid, 20);
  await expectColumnCellTexts(grid, 'String', STRINGS);
});

test('advanced filters', async ({ page }) => {
  const grid = getGrid(page);

  await openAdvancedFilters(page);
  await page.getByLabel('Sort String Ascending').click();

  await page.getByRole('button', { name: 'Done' }).click();
  await waitForLoadingDone(page);
  await moveMouseAwayFromTable(page);
  await expectColumnCellTexts(grid, 'String', STRINGS_ASCENDING);

  await openAdvancedFilters(page);
  await page.getByLabel('Sort String Descending').click();

  await page.getByRole('button', { name: 'Done' }).click();
  await waitForLoadingDone(page);
  await moveMouseAwayFromTable(page);
  await expectColumnCellTexts(grid, 'String', STRINGS_DESCENDING);

  await openAdvancedFilters(page);
  await page.getByPlaceholder('Enter value').click();
  await page.keyboard.type('a999');

  await page.getByRole('button', { name: 'Done' }).click();
  await waitForLoadingDone(page);
  await moveMouseAwayFromTable(page);
  await expectGridRowCount(grid, 9);
  await expectColumnCellTexts(grid, 'Int', A999_INTS);

  await openAdvancedFilters(page);
  await page.getByLabel('Remove Filter').click();

  await page.getByRole('button', { name: 'Done' }).click();
  await waitForLoadingDone(page);
  await moveMouseAwayFromTable(page);
  await expectGridRowCount(grid, 20);
  await expectColumnCellTexts(grid, 'String', STRINGS_DESCENDING);

  // Clear deselects every value, which filters out every row
  await openAdvancedFilters(page);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();

  await page.getByRole('button', { name: 'Done' }).click();
  await waitForLoadingDone(page);
  await moveMouseAwayFromTable(page);
  await expectGridRowCount(grid, 0);
  expect(await getColumnHeaderNames(grid)).toEqual(ALL_COLUMNS);

  await openAdvancedFilters(page);
  await page.getByRole('button', { name: 'Select All' }).click();

  await page.getByRole('button', { name: 'Done' }).click();
  await waitForLoadingDone(page);
  await moveMouseAwayFromTable(page);
  await expectGridRowCount(grid, 20);
  await expectColumnCellTexts(grid, 'String', STRINGS_DESCENDING);
});

test('sort by', async ({ page }) => {
  const grid = getGrid(page);

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });

  await page.getByRole('button', { name: 'Sort By' }).hover();

  await page.getByRole('button', { name: 'String Ascending' }).click();

  await waitForLoadingDone(page);
  await expectColumnCellTexts(grid, 'String', STRINGS_ASCENDING);

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });

  await page.getByRole('button', { name: 'Sort By' }).hover();
  await page.getByRole('button', { name: 'String Descending' }).click();

  await waitForLoadingDone(page);
  await expectColumnCellTexts(grid, 'String', STRINGS_DESCENDING);

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });

  await page.getByRole('button', { name: 'Sort By' }).hover();
  await page.getByRole('button', { name: 'Remove Sort' }).click();

  await waitForLoadingDone(page);
  await expectColumnCellTexts(grid, 'String', STRINGS);
});

test('freeze column', async ({ page }) => {
  const grid = getGrid(page);
  await moveMouseAwayFromTable(page);
  const baseline = await getColumnBackgroundColors(grid, 'String');

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });

  await page.getByRole('button', { name: 'Freeze Column' }).click();

  await waitForLoadingDone(page);
  await moveMouseAwayFromTable(page);
  // Frozen columns are painted with their own background instead of the row
  // stripes, which are the same in every column
  await expectHighlightedRows(grid, 'String', baseline, [...baseline.keys()]);
  await expectHighlightedRows(grid, 'Int', baseline, []);
  await expectColumnHeaderNames(grid, ALL_COLUMNS);
  await expectColumnCellTexts(grid, 'String', STRINGS);

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });

  await page.getByRole('button', { name: 'Unfreeze Column' }).click();

  await waitForLoadingDone(page);
  await moveMouseAwayFromTable(page);
  await expectHighlightedRows(grid, 'String', baseline, []);
  await expectColumnHeaderNames(grid, ALL_COLUMNS);
});

test('reverse table', async ({ page }) => {
  const grid = getGrid(page);

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 20 } });

  await page.getByRole('button', { name: 'Reverse Table' }).click();

  await waitForLoadingDone(page);
  await expectColumnCellTexts(grid, 'String', [
    'a999',
    'a18981',
    'a999',
    'a16983',
    'a999',
    'a14985',
    'a999',
    'a12987',
    'null',
  ]);
  await expectColumnCellTexts(grid, 'Int', ['36,963', '34,965', '32,967']);
});

test('filter by value', async ({ page }) => {
  const grid = getGrid(page);

  // Row 1, which is a999
  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 60 } });
  await expectContextMenus(page, 1);

  await page.getByRole('button', { name: 'Filter by Value' }).hover();
  await expectContextMenus(page, 2);
  await page.getByRole('button', { name: 'text is exactly' }).click();

  await waitForLoadingDone(page);
  await expectGridRowCount(grid, 9);
  await expectColumnCellTexts(grid, 'String', Array(9).fill('a999'));
  await expectColumnCellTexts(grid, 'Int', A999_INTS);

  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 60 } });
  await page.getByRole('button', { name: 'Clear Column Filter' }).click();
});

test('go to', async ({ page }) => {
  const grid = getGrid(page);
  const baseline = await getColumnBackgroundColors(grid, 'String');

  // Row 1, which is a999
  await page
    .locator('.iris-grid .grid-wrapper')
    .click({ button: 'right', position: { x: 20, y: 60 } });
  await expectContextMenus(page, 1);

  await page.getByRole('button', { name: 'Go to' }).click();
  // The bar shrinks the grid while it slides up, so the rows in view change
  await expect(page.locator('.goto-row')).toHaveClass(
    /iris-grid-bottom-bar-slide-up-enter-done/
  );
  await page.getByLabel('filter-type-select').selectOption('Equals');

  // Matches are selected, and a999 is in every odd row but 11
  await waitForLoadingDone(page);
  await expectHighlightedRows(grid, 'String', baseline, [1]);

  // Each seek is async, so wait for it to land before asking for the next one
  await page.locator('[aria-label="Next match"]').first().click();
  await waitForLoadingDone(page);
  await expectHighlightedRows(grid, 'String', baseline, [3]);

  await page.locator('[aria-label="Next match"]').first().click();

  await waitForLoadingDone(page);
  await expectHighlightedRows(grid, 'String', baseline, [5]);

  await page.locator('[aria-label="Previous match"]').first().click();

  await waitForLoadingDone(page);
  await expectHighlightedRows(grid, 'String', baseline, [3]);
  await expectGridRowCount(grid, 20);
});

test('open custom context menu with another custom context menu open', async ({
  page,
}) => {
  // The console input focuses itself once its editor is created, which would
  // blur and close a context menu opened before then
  await expect(page.locator('.console-input .monaco-editor')).toBeVisible();

  await page.getByText('Console', { exact: true }).click({ button: 'right' });
  await expect(page.getByText('Close', { exact: true })).toHaveCount(1);

  await page
    .getByText('Command History')
    .click({ button: 'right', force: true });
  await expect(page.getByText('Close', { exact: true })).toHaveCount(1);

  await page.getByText('Console', { exact: true }).click({ force: true });
});
