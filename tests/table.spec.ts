import { test, expect, type Locator, type Page } from '@playwright/test';
import {
  clickCell,
  expectCellText,
  expectColumnCellTexts,
  getCanvasColor,
  getCellRect,
  getColumnHeaderGroupRect,
  getGridDescription,
  getVisibleRows,
} from '@deephaven/playwright-grid';
import {
  gotoPage,
  openTable,
  getColumnSeparatorPosition,
  dragColumnSeparator,
  getGrid,
  expectGridRowCount,
  getColumnBackgroundColors,
  expectHighlightedRows,
} from './utils';

async function waitForLoadingDone(page: Page) {
  await expect(
    page.locator('.iris-grid .iris-grid-loading-status')
  ).toHaveCount(0);
}

/**
 * Get the colour painted where a column's right separator crosses a header row
 * @param grid Grid to read
 * @param column Column whose right edge to read
 * @param group Header group in the row to read
 * @returns The colour of the separator
 */
async function getSeparatorColor(
  grid: Locator,
  column: string,
  group: string
): Promise<string> {
  const [cell, groupRect] = await Promise.all([
    getCellRect(grid, column, 0),
    getColumnHeaderGroupRect(grid, group),
  ]);
  return getCanvasColor(
    grid,
    cell.x + cell.width,
    groupRect.y + groupRect.height / 2
  );
}

/**
 * Wait for a column to be resized
 * @param grid Grid to read
 * @param column Column to measure
 * @param width Expected width of the column
 */
async function expectColumnWidth(
  grid: Locator,
  column: string,
  width: number
): Promise<void> {
  await expect
    .poll(async () => (await getCellRect(grid, column, 0)).width)
    .toBe(width);
}

test('can open a simple table', async ({ page }) => {
  await gotoPage(page, '');
  await openTable(page, 'simple_table');
  // Now we should be able to check the snapshot
  await expect(page.locator('.iris-grid-panel .iris-grid')).toHaveScreenshot();
});

test('can make a non-contiguous table row selection', async ({ page }) => {
  await gotoPage(page, '');
  await openTable(page, 'simple_table');

  const grid = await page.locator('.iris-grid-panel .iris-grid');
  const gridLocation = await grid.boundingBox();
  expect(gridLocation).not.toBeNull();
  if (gridLocation === null) return;

  // Based on default row and header height in IrisGridTheme
  // Ideally this would be calculated from the current theme
  const rowHeight = 19;
  const columnHeaderHeight = 30;

  // ctrl+click on every other row for 9 rows, starting at row 0 after the header
  /* eslint-disable no-await-in-loop */
  for (let i = 0; i < 9; i += 1) {
    await page.keyboard.down('Control');
    await page.mouse.click(
      gridLocation.x + 1, // plus one so we click on the first pixel not 0
      gridLocation.y + 1 + columnHeaderHeight + rowHeight * i * 2
      // times 2 because we're skipping every other row
    );
    await page.keyboard.up('Control');
  }
  /* eslint-enable no-await-in-loop */

  await expect(page.locator('.iris-grid-panel .iris-grid')).toHaveScreenshot();
});

test('clicking a row in a keyed table selects all rows with the same key', async ({
  page,
}) => {
  await gotoPage(page, '');
  await openTable(page, 'keyed_table');

  const grid = page.locator('.iris-grid-panel .iris-grid');
  const gridLocation = await grid.boundingBox();
  expect(gridLocation).not.toBeNull();
  if (gridLocation === null) return;

  const rowHeight = 19;
  const columnHeaderHeight = 30;

  // Click row 0 (Key=0). Rows 0, 5, 10, 15 all share Key=0 and should be selected.
  await page.mouse.click(
    gridLocation.x + 1,
    gridLocation.y + 1 + columnHeaderHeight + 0.5 * rowHeight
  );

  await expect(page.locator('.iris-grid-panel .iris-grid')).toHaveScreenshot();
});

test('ctrl+clicking rows in a keyed table selects multiple key groups', async ({
  page,
}) => {
  await gotoPage(page, '');
  await openTable(page, 'keyed_table');

  const grid = getGrid(page);
  const baseline = await getColumnBackgroundColors(grid, 'Key');

  // Click row 0 (Key=0), then ctrl+click row 1 (Key=1).
  // All rows for Key=0 and Key=1 should be selected.
  await clickCell(grid, 'Key', 0);
  await clickCell(grid, 'Key', 1, { modifiers: ['ControlOrMeta'] });
  await page.mouse.move(0, 0);

  expect(await getGridDescription(grid)).toMatch(/ 2 keys selected\. /);
  await expectHighlightedRows(
    grid,
    'Key',
    baseline,
    [0, 1, 5, 6, 10, 11, 15, 16]
  );
});

test('shift+clicking rows in a keyed table selects the range of keys', async ({
  page,
}) => {
  await gotoPage(page, '');
  await openTable(page, 'keyed_table');

  const grid = getGrid(page);
  const baseline = await getColumnBackgroundColors(grid, 'Key');

  // Click row 0 (Key=0), then shift+click row 2 (Key=2).
  // The shift-click extend picks up keys 0, 1, 2, so every row with those
  // keys should be highlighted.
  await clickCell(grid, 'Key', 0);
  await clickCell(grid, 'Key', 2, { modifiers: ['Shift'] });
  await page.mouse.move(0, 0);

  expect(await getGridDescription(grid)).toMatch(/ 3 keys selected\. /);
  await expectHighlightedRows(
    grid,
    'Key',
    baseline,
    [0, 1, 2, 5, 6, 7, 10, 11, 12, 15, 16, 17]
  );
});

test('can open a table with column header groups', async ({ page }) => {
  await gotoPage(page, '');
  await openTable(page, 'simple_table_header_group');
  // Now we should be able to check the snapshot
  await expect(page.locator('.iris-grid-panel .iris-grid')).toHaveScreenshot();
});

test.describe('tests simple table operations', () => {
  test.beforeEach(async ({ page }) => {
    await gotoPage(page, '');
    await openTable(page, 'simple_table');
    const tableOperationsMenu = page.locator(
      'data-testid=btn-iris-grid-settings-button-table'
    );
    await tableOperationsMenu.click();

    // Wait for Table Options menu to show
    await expect(page.locator('.table-sidebar')).toHaveCount(1);
  });

  test('can download table successfully', async ({ page, browserName }) => {
    // open Download CSV panel
    await page.locator('data-testid=menu-item-Download CSV').click();

    const downloadButton = page.locator(
      'data-testid=btn-csv-exporter-download'
    );
    expect(downloadButton).toHaveCount(1);

    // try renaming file before downloading
    const fileNameInputField = page.locator(
      'data-testid=input-csv-exporter-file-name'
    );
    // Triple click to highlight current, autogenerated name
    await fileNameInputField.click({ clickCount: 3 });
    await page.keyboard.type('sin-and-cos.csv');
    await expect(fileNameInputField).toHaveValue('sin-and-cos.csv');

    // webkit is flaky
    if (browserName === 'webkit') {
      downloadButton.click();
    } else {
      const downloadPromise = page.waitForEvent('download');
      downloadButton.click();
      await downloadPromise;
    }

    // Wait for download to complete
    await expect(
      page.locator('.progress.progress-bar-striped.progress-bar-animated')
    ).toHaveCount(0);

    await expect(
      page.locator('.progress .progress-bar.bg-success')
    ).toHaveCount(1);
  });

  test('go to', async ({ page }) => {
    // open with sidepanel button
    await page.locator('data-testid=menu-item-Go to').click();

    const gotoBar = page.locator('.iris-grid-bottom-bar.goto-row');
    const gotoBarInputField = gotoBar.getByPlaceholder('Row number');

    // wait for panel to open
    await expect(gotoBarInputField).toHaveCount(1);

    // test invalid row index
    await gotoBarInputField.click();
    await page.keyboard.type('641');
    await expect(gotoBar.locator('.goto-row-wrapper .text-danger')).toHaveCount(
      1
    );

    // test valid row index (row 64)
    await page.keyboard.press('Backspace');
    await expect(gotoBar.locator('.goto-row-wrapper .text-danger')).toHaveCount(
      0
    );

    // Row numbers start at 1, so row 64 is index 63
    const grid = getGrid(page);
    await expect.poll(() => getVisibleRows(grid)).toContain(63);
    await expectCellText(grid, 'x', 63, '63');
    expect(await getGridDescription(grid)).toMatch(/ 1 row selected\. /);

    // close with sidepanel button
    await page.locator('data-testid=menu-item-Go to').click();

    await expect(gotoBar).toHaveCount(0);
  });

  test('advanced filters', async ({ page }) => {
    // turn quick filters on
    const quickFiltersItem = page.locator(
      'data-testid=menu-item-Quick Filters'
    );
    await quickFiltersItem.click();

    // wait for toggle to switch to 'on'
    await expect(
      quickFiltersItem.locator('.btn.btn-switch.active')
    ).toHaveCount(1);

    // Enabling quick filters should focus the first column
    // Move to the 2nd column (y column)
    await page.keyboard.press('Tab');
    await page.waitForTimeout(200);

    await page
      .locator('.iris-grid .grid-wrapper button.advanced-filter-button')
      .first() // For some reason we render 2 buttons under each other?
      .click();

    // wait for the panel to open
    await expect(page.locator('.advanced-filter-creator')).toHaveCount(1);

    // Apply filter (greater than 0)
    const selectionMenu = page
      .locator('.advanced-filter-creator')
      .locator('select');
    await selectionMenu.click();
    await selectionMenu.selectOption('greaterThan');
    await page
      .locator('.advanced-filter-creator')
      .getByPlaceholder('Enter value')
      .click();
    await page.keyboard.type('0');

    // wait for filter adding to appear
    const addFilterItem = page.locator(
      '.advanced-filter-creator .add-filter-item'
    );
    await expect(addFilterItem).toHaveCount(1);

    // Apply additional filter (OR equal to 0)
    const selectionMenu2 = selectionMenu.nth(1);
    await addFilterItem.locator('button:has-text("OR")').click();
    await selectionMenu2.click();
    await selectionMenu2.selectOption('eq');
    await page
      .locator('.advanced-filter-creator')
      .getByPlaceholder('Enter value')
      .nth(1)
      .click();
    await page.keyboard.type('0');

    await page
      .locator('.advanced-filter-creator')
      .locator('button:has-text("Done")')
      .click();

    // Wait until it's done loading
    await expect(page.locator('.iris-grid .iris-grid-loading')).toHaveCount(0);

    // y=sin(x), and is >= 0 for 51 of the first 100 integers
    const grid = getGrid(page);
    await expectGridRowCount(grid, 51);
    await expectColumnCellTexts(grid, 'x', [
      '0',
      '1',
      '2',
      '3',
      '7',
      '8',
      '9',
      '13',
      '14',
      '15',
    ]);

    // quick filter section (previously its own test)

    // check if quick filters are still on
    await expect(
      page
        .locator('data-testid=menu-item-Quick Filters')
        .locator('.btn.btn-switch.active')
    ).toHaveCount(1);

    // Click the quick filter box (x column)
    // Note: This may click in the wrong place if the browser size is changed
    await page
      .locator('.iris-grid .grid-wrapper')
      .click({ position: { x: 20, y: 35 } });

    // Apply filter (greater 37)
    await page.keyboard.type('>37');

    // Wait until it's done loading
    await waitForLoadingDone(page);

    await expectGridRowCount(grid, 32);
    await expectColumnCellTexts(grid, 'x', [
      '38',
      '39',
      '40',
      '44',
      '45',
      '46',
      '47',
      '51',
    ]);

    // Sort from the advanced filter dialog (x column is still focused)
    await page
      .locator('.iris-grid .grid-wrapper button.advanced-filter-button')
      .first()
      .click();
    const advancedFilterCreator = page.locator('.advanced-filter-creator');
    await expect(advancedFilterCreator).toHaveCount(1);

    const sortDescending = advancedFilterCreator.getByRole('button', {
      name: 'Sort x Descending',
    });
    await sortDescending.click();
    // The active state is derived from the model sort, so it confirms the
    // sort reached the model rather than just toggling the button
    await expect(sortDescending).toHaveClass(/active/);
    await waitForLoadingDone(page);

    await advancedFilterCreator.locator('button:has-text("Done")').click();
    await expect(advancedFilterCreator).toHaveCount(0);

    // Sorting keeps both filters and reverses the order
    await expectGridRowCount(grid, 32);
    await expectColumnCellTexts(grid, 'x', [
      '97',
      '96',
      '95',
      '91',
      '90',
      '89',
      '88',
      '84',
    ]);
  });
});

test.describe('column separators', () => {
  test.beforeEach(async ({ page }) => {
    await gotoPage(page, '');
    await openTable(page, 'simple_table');
    await waitForLoadingDone(page);
  });

  test('change color on hover', async ({ page }) => {
    // Get the position of the first column separator
    const separatorPos = await getColumnSeparatorPosition(page, 0);

    // Move mouse to separator position to test basic interaction
    await page.mouse.move(separatorPos.x, separatorPos.y);

    // Wait a bit for any cursor updates
    await page.waitForTimeout(100);

    // Take a screenshot to verify interaction
    await expect(page.locator('.iris-grid-panel .iris-grid')).toHaveScreenshot(
      'column-separator-hover.png'
    );
  });

  test('resize column on mouse drag', async ({ page }) => {
    const grid = getGrid(page);
    const [x, y] = await Promise.all([
      getCellRect(grid, 'x', 0),
      getCellRect(grid, 'y', 0),
    ]);

    await dragColumnSeparator(page, 0, 50);

    await expectColumnWidth(grid, 'x', x.width + 50);
    // Columns to the right move over rather than shrinking
    await expectColumnWidth(grid, 'y', y.width);
    expect((await getCellRect(grid, 'y', 0)).x).toBe(y.x + 50);
  });
});

test.describe('column group separators', () => {
  test.beforeEach(async ({ page }) => {
    await gotoPage(page, '');
    // Open table with column groups for group separator testing
    await openTable(page, 'simple_table_header_group');
  });

  test('change color on hover on level 0', async ({ page }) => {
    const grid = getGrid(page);
    const before = await getSeparatorColor(grid, 'x', 'YandZ');

    // Hover the separator between column "x" and the "YandZ" group (column 0, depth 1)
    const separatorPos = await getColumnSeparatorPosition(page, 0, 1);
    await page.mouse.move(separatorPos.x, separatorPos.y);

    await expect
      .poll(() => getSeparatorColor(grid, 'x', 'YandZ'))
      .not.toBe(before);
  });

  test('resize column group on mouse drag', async ({ page }) => {
    const grid = getGrid(page);
    const [all, z] = await Promise.all([
      getColumnHeaderGroupRect(grid, 'All'),
      getCellRect(grid, 'z', 0),
    ]);

    // Resize the "All" group by its right edge (last column = 2, depth = 0)
    await dragColumnSeparator(page, 2, 50, 0);

    // The last column in the group takes up the change
    await expectColumnWidth(grid, 'z', z.width + 50);
    expect((await getColumnHeaderGroupRect(grid, 'All')).width).toBe(
      all.width + 50
    );
  });

  test('resize nested column groups at depth 1', async ({ page }) => {
    const grid = getGrid(page);
    const [yAndZ, z] = await Promise.all([
      getColumnHeaderGroupRect(grid, 'YandZ'),
      getCellRect(grid, 'z', 0),
    ]);

    // Resize the "YandZ" group by its right edge (last column = 2, depth = 1)
    await dragColumnSeparator(page, 2, -20, 1);

    await expectColumnWidth(grid, 'z', z.width - 20);
    expect((await getColumnHeaderGroupRect(grid, 'YandZ')).width).toBe(
      yAndZ.width - 20
    );
  });

  test('still highlights on hover after selecting rows by drag', async ({
    page,
  }) => {
    const grid = getGrid(page);
    const [first, second] = await Promise.all([
      getCellRect(grid, 'x', 0),
      getCellRect(grid, 'x', 1),
    ]);
    const gridBox = await grid.locator('canvas.grid-canvas').boundingBox();
    expect(gridBox).not.toBeNull();
    if (gridBox === null) return;

    // Drag over column data to select 2 rows
    const dataX = gridBox.x + first.x + first.width / 2;
    await page.mouse.move(dataX, gridBox.y + first.y + first.height / 2);
    await page.mouse.down();
    await page.mouse.move(dataX, gridBox.y + second.y + second.height / 2, {
      steps: 10,
    });
    await page.mouse.up();
    expect(await getGridDescription(grid)).toMatch(/ 2 rows selected\. /);

    const before = await getSeparatorColor(grid, 'x', 'YandZ');

    // Hover over a column group separator (column 0, depth 1)
    const separatorPos = await getColumnSeparatorPosition(page, 0, 1);
    await page.mouse.move(separatorPos.x, separatorPos.y);

    // The separator should still highlight on hover even though a row
    // selection drag happened just before
    await expect
      .poll(() => getSeparatorColor(grid, 'x', 'YandZ'))
      .not.toBe(before);
  });
});
