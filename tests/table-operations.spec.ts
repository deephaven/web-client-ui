import { test, expect, type Locator, type Page } from '@playwright/test';
import {
  expectColumnCellTexts,
  expectColumnHeaderNames,
  getCellRect,
  getColumnHeaderGroupNames,
  getColumnHeaderGroupRect,
} from '@deephaven/playwright-grid';
import {
  makeTableCommand,
  pasteInMonaco,
  TableTypes,
  dragComponent,
  waitForLoadingDone,
  openTableOption,
  generateVarName,
  openTable,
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
const STRINGS = ['null', 'a999', 'a2997', 'a999', 'a4995', 'a999', 'a6993'];

/** Each distinct String of all_types, in order of first appearance */
const DISTINCT_STRINGS = [
  'null',
  'a999',
  'a2997',
  'a4995',
  'a6993',
  'a8991',
  'a10989',
  'a12987',
  'a14985',
  'a16983',
  'a18981',
];

/** The Int column of the 9 rows of all_types where String is a999 */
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

/** Formatting is checked in a few columns, as a rule may format one cell or the whole row */
const FORMATTED_COLUMNS = ['String', 'Int', 'Double'];

/**
 * All the visible rows
 * @param baseline Colours taken before formatting, keyed by visible row
 * @returns The visible row indexes
 */
function allRows(baseline: Map<number, string>): number[] {
  return [...baseline.keys()];
}

/**
 * All the visible rows except some
 * @param baseline Colours taken before formatting, keyed by visible row
 * @param excluded Rows to leave out
 * @returns The visible row indexes, without the excluded rows
 */
function allRowsExcept(
  baseline: Map<number, string>,
  excluded: number[]
): number[] {
  return allRows(baseline).filter(row => !excluded.includes(row));
}

/**
 * Expect the same rows to be highlighted in every formatted column, as a row formatting rule does
 * @param grid Grid to check
 * @param baseline Colours taken before formatting, keyed by visible row
 * @param expectedRows Rows expected to be highlighted
 */
async function expectHighlightedRowsInColumns(
  grid: Locator,
  baseline: Map<number, string>,
  expectedRows: number[]
): Promise<void> {
  for (let i = 0; i < FORMATTED_COLUMNS.length; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await expectHighlightedRows(
      grid,
      FORMATTED_COLUMNS[i],
      baseline,
      expectedRows
    );
  }
}

/**
 * Expect a column header group to span from the left of one column to the right of another
 * @param grid Grid to check
 * @param group Name of the group
 * @param first First column in the group
 * @param last Last column in the group
 */
async function expectGroupSpans(
  grid: Locator,
  group: string,
  first: string,
  last: string
): Promise<void> {
  const [groupRect, firstRect, lastRect] = await Promise.all([
    getColumnHeaderGroupRect(grid, group),
    getCellRect(grid, first, 0),
    getCellRect(grid, last, 0),
  ]);
  expect(groupRect.x).toBe(firstRect.x);
  expect(groupRect.x + groupRect.width).toBe(lastRect.x + lastRect.width);
}

async function changeCondFormatComparison(
  page: Page,
  condition: string,
  column = ''
) {
  const formattingRule = page.locator('.formatting-item');
  const conditionPicker = page.locator('data-testid=condition-select');
  const highlightCell = page.getByRole('button', { name: 'Conditional' });
  const doneButton = page.getByRole('button', { name: 'Done' });
  const columnCombo = page.getByRole('combobox').first();

  await expect(formattingRule).toHaveCount(1);
  await expect(conditionPicker).toHaveCount(0);
  await expect(highlightCell).toHaveCount(0);

  await formattingRule.click();

  await expect(formattingRule).toHaveCount(0);
  await expect(conditionPicker).toHaveCount(1);
  await expect(highlightCell).toHaveCount(1);
  await expect(columnCombo).toHaveCount(1);
  await expect(page.getByText('Edit Formatting Rule')).toHaveCount(1);

  await highlightCell.click();
  await expect(highlightCell).toHaveClass(
    'btn btn-icon btn-formatter-type active'
  );
  if (column !== '') {
    await columnCombo.fill(column);
    await expect(
      page.getByRole('option', { name: column, exact: true })
    ).toBeVisible();
    await page.getByRole('option', { name: column, exact: true }).click();

    await page.locator('.style-editor').click();
    await page
      .locator('.style-options')
      .getByRole('button', { name: 'Positive' })
      .click();
  }

  await conditionPicker.click();
  await page.getByRole('option', { name: condition }).click();

  await doneButton.click();

  await expect(formattingRule).toHaveCount(1);
  await expect(conditionPicker).toHaveCount(0);
  await expect(highlightCell).toHaveCount(0);
  await expect(columnCombo).toHaveCount(0);
  await waitForLoadingDone(page);
}

async function changeCondFormatHighlight(page: Page) {
  const formattingRule = page.locator('.formatting-item');
  const highlightRow = page.getByRole('button', { name: 'Rows' });
  const doneButton = page.getByRole('button', { name: 'Done' });

  await expect(formattingRule).toHaveCount(1);
  await expect(highlightRow).toHaveCount(0);
  await expect(doneButton).toHaveCount(0);

  await formattingRule.click();

  await expect(highlightRow).toHaveCount(1);
  await expect(doneButton).toHaveCount(1);

  await highlightRow.click();
  await expect(highlightRow).toHaveClass(
    'btn btn-icon btn-formatter-type active'
  );
  await doneButton.click();

  await expect(formattingRule).toHaveCount(1);
  await expect(highlightRow).toHaveCount(0);
  await expect(doneButton).toHaveCount(0);
  await waitForLoadingDone(page);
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

  await openTable(page, 'all_types');

  const tableOperationsMenu = page.locator(
    'data-testid=btn-iris-grid-settings-button-table'
  );
  await tableOperationsMenu.click();

  // Wait for Table Options menu to show
  await expect(page.locator('.table-sidebar')).toHaveCount(1);
});

test('select distinct values', async ({ page }) => {
  const grid = getGrid(page);

  await openTableOption(page, 'Select Distinct Values');

  const columnSelect = page.getByRole('combobox');
  await expect(columnSelect).toHaveCount(1);

  await columnSelect.selectOption('String');

  await expectGridRowCount(grid, 11);
  await expectColumnHeaderNames(grid, ['String']);
  await expectColumnCellTexts(grid, 'String', DISTINCT_STRINGS);
});

test('search', async ({ page }) => {
  const grid = getGrid(page);

  await page.getByText('Search Bar').click();

  const searchBar = page.getByTestId('cross-column-search');
  await expect(searchBar).toHaveCount(1);

  await searchBar.click();
  await page.keyboard.type('2');

  await expect(searchBar).toHaveValue('2');

  // Wait until it's done loading
  await waitForLoadingDone(page);

  // Check snapshot
  await expectGridRowCount(grid, 2);
  await expectColumnCellTexts(grid, 'String', ['a2997', 'a12987']);

  // Clear search query
  await page.keyboard.press('Backspace');

  await expect(searchBar).toHaveValue('');

  // Wait until it's done loading
  await waitForLoadingDone(page);

  // Check snapshot
  await expectGridRowCount(grid, 20);
  await expectColumnCellTexts(grid, 'String', STRINGS);
});

test('conditional format', async ({ page }) => {
  const grid = getGrid(page);
  // Row stripes are the same in every column, so one column is the baseline for all of them
  const baseline = await getColumnBackgroundColors(grid, 'String');

  await openTableOption(page, 'Conditional Formatting');

  await test.step('Setup new formatting rule', async () => {
    await page.getByRole('button', { name: 'Add New Rule' }).click();
    await page.locator('.style-editor').click();
    await page.getByRole('button', { name: 'Positive' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
  });

  await test.step('Is null', async () => {
    await changeCondFormatComparison(page, 'is null');
    await expectHighlightedRows(grid, 'String', baseline, [0, 11]);
    await expectHighlightedRows(grid, 'Int', baseline, []);

    await changeCondFormatHighlight(page);
    await expectHighlightedRowsInColumns(grid, baseline, [0, 11]);
  });

  await test.step('Is not null', async () => {
    await changeCondFormatComparison(page, 'is not null');
    await expectHighlightedRows(
      grid,
      'String',
      baseline,
      allRowsExcept(baseline, [0, 11])
    );
    await expectHighlightedRows(grid, 'Int', baseline, []);

    await changeCondFormatHighlight(page);
    await expectHighlightedRowsInColumns(
      grid,
      baseline,
      allRowsExcept(baseline, [0, 11])
    );
  });

  await test.step('Change column', async () => {
    await changeCondFormatComparison(page, 'is not null', 'Int');
    await expectHighlightedRows(
      grid,
      'Int',
      baseline,
      allRowsExcept(baseline, [0, 12])
    );
    await expectHighlightedRows(grid, 'String', baseline, []);

    await changeCondFormatHighlight(page);
    await expectHighlightedRowsInColumns(
      grid,
      baseline,
      allRowsExcept(baseline, [0, 12])
    );
  });

  await test.step('Cross-column comparison', async () => {
    const formattingRule = page.locator('.formatting-item');
    const editor = page.locator('.conditional-format-editor').first();
    const conditionPicker = page.locator('data-testid=condition-select');
    const highlightCell = editor.getByRole('button', { name: 'Conditional' });
    const doneButton = editor.getByRole('button', { name: 'Done' });

    await formattingRule.click();
    await highlightCell.click();

    // Pick "is equal to" from the Cross-Column section of the condition picker.
    // The same label appears in both Value (index 0) and Cross-Column (index 1).
    await conditionPicker.click();
    await page.getByRole('option', { name: 'is equal to' }).nth(1).click();

    // Verify the RHV column picker is visible, confirming cross-column mode is active
    await expect(
      page.locator('.condition-editor').getByRole('combobox')
    ).toBeVisible();

    await doneButton.click();
    await waitForLoadingDone(page);
    await expectHighlightedRows(grid, 'Int', baseline, allRows(baseline));
    await expectHighlightedRows(grid, 'Double', baseline, []);
    await expectHighlightedRows(grid, 'String', baseline, []);
  });

  await test.step('Multiple formatted columns', async () => {
    const formattingRule = page.locator('.formatting-item');
    const editor = page.locator('.conditional-format-editor').first();
    const highlightCell = editor.getByRole('button', { name: 'Conditional' });
    const doneButton = editor.getByRole('button', { name: 'Done' });

    await formattingRule.click();
    await highlightCell.click();

    // Open the "Apply to Columns" MultiSelect, filter to Double, then select it.
    // Use click + pressSequentially (not fill) to ensure React's synthetic input
    // event fires reliably in all browsers, then keyboard-select to avoid DOM
    // stability issues during filtering.
    const multiSelectInput = editor.locator('.dh-multi-select-input').first();
    await multiSelectInput.click();
    await multiSelectInput.pressSequentially('Double');
    await expect(page.locator('[data-key="Double"]')).toBeVisible();
    await page.keyboard.press('ArrowDown'); // Focus first option in the listbox
    await page.keyboard.press('Enter'); // Toggle/select the focused option
    await page.keyboard.press('Escape');

    await doneButton.click();
    await waitForLoadingDone(page);
    await expectHighlightedRows(grid, 'Int', baseline, allRows(baseline));
    await expectHighlightedRows(grid, 'Double', baseline, allRows(baseline));
    await expectHighlightedRows(grid, 'String', baseline, []);
  });

  await test.step('Cross-column comparison with multiple formatted columns', async () => {
    // At this point the rule has both: cross-column comparison AND multiple formatted columns.
    // Open and verify the combined state loads correctly, then re-save.
    const formattingRule = page.locator('.formatting-item');
    const editor = page.locator('.conditional-format-editor').first();
    const conditionPicker = editor.locator('data-testid=condition-select');
    const highlightCell = editor.getByRole('button', { name: 'Conditional' });
    const doneButton = editor.getByRole('button', { name: 'Done' });

    await formattingRule.click();
    await highlightCell.click();

    // Verify the RHV column combobox is visible (cross-column mode loaded)
    await expect(conditionPicker).toBeVisible();
    await expect(
      editor.locator('.condition-editor').getByRole('combobox')
    ).toBeVisible();

    // Verify multiple column tags are shown in the Apply to Columns MultiSelect
    await expect(
      editor.locator('.dh-multi-select-trigger').getByText('Int')
    ).toBeVisible();
    await expect(
      editor.locator('.dh-multi-select-trigger').getByText('Double')
    ).toBeVisible();

    await doneButton.click();
    await waitForLoadingDone(page);
    await expectHighlightedRows(grid, 'Int', baseline, allRows(baseline));
    await expectHighlightedRows(grid, 'Double', baseline, allRows(baseline));
    await expectHighlightedRows(grid, 'String', baseline, []);
  });

  await test.step('Cancel', async () => {
    const formattingRule = page.locator('.formatting-item');
    const conditionPicker = page.locator('data-testid=condition-select');

    await expect(conditionPicker).toHaveCount(0);

    await formattingRule.click();
    await conditionPicker.click();
    await page.getByRole('option', { name: 'is null' }).click();
    await page
      .locator('.conditional-format-editor')
      .getByRole('button', { name: 'Cancel' })
      .click();

    await waitForLoadingDone(page);
    await expectHighlightedRows(grid, 'Int', baseline, allRows(baseline));
    await expectHighlightedRows(grid, 'Double', baseline, allRows(baseline));
    await expectHighlightedRows(grid, 'String', baseline, []);
  });

  await test.step('Delete', async () => {
    await page.getByRole('button', { name: 'Delete rule' }).click();

    await waitForLoadingDone(page);
    await expectHighlightedRowsInColumns(grid, baseline, []);
  });
});

test('organize columns', async ({ page }) => {
  const grid = getGrid(page);

  await openTableOption(page, 'Organize Columns');

  await test.step('Search', async () => {
    // The snapshot includes React Spectrum's hover style on the search field, which is
    // only applied on pointerenter. If the previous click left the pointer where the
    // field renders, no pointerenter fires, so move the pointer off before clicking.
    await page.mouse.move(0, 0);
    await page.getByLabel('Search columns').click();

    // changed so the word "string" doesn't show up on screen due to a kerning issue
    // https://github.com/microsoft/playwright/issues/20203
    await page.keyboard.type('bigd');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await expect(page.getByLabel('Search columns')).toHaveValue('bigd');
    const selectedItems = page.locator(
      '.visibility-ordering-builder .tree-item.isSelected'
    );
    await expect(selectedItems).toHaveCount(1);
    await expect(selectedItems).toContainText('BigDec');
  });

  await test.step('Move Selection Down', async () => {
    await page.getByRole('button', { name: 'Move selection down' }).click();
    await page.getByRole('button', { name: 'Move selection down' }).click();

    await expectColumnHeaderNames(grid, [
      'String',
      'Int',
      'Long',
      'Float',
      'Double',
      'Bool',
      'Char',
      'Short',
      'BigInt',
      'Byte',
      'BigDec',
    ]);
  });

  await test.step('Move Selection Up', async () => {
    await page.getByRole('button', { name: 'Move selection up' }).click();

    await expectColumnHeaderNames(grid, [
      'String',
      'Int',
      'Long',
      'Float',
      'Double',
      'Bool',
      'Char',
      'Short',
      'BigInt',
      'BigDec',
      'Byte',
    ]);
  });

  await test.step('Move Selection to Bottom', async () => {
    await page
      .getByRole('button', { name: 'Move selection to bottom' })
      .click();

    await expectColumnHeaderNames(grid, [
      'String',
      'Int',
      'Long',
      'Float',
      'Double',
      'Bool',
      'Char',
      'Short',
      'BigInt',
      'Byte',
      'BigDec',
    ]);
  });

  await test.step('Move Selection to Top', async () => {
    await page.getByRole('button', { name: 'Move selection to top' }).click();

    await expectColumnHeaderNames(grid, [
      'BigDec',
      'String',
      'Int',
      'Long',
      'Float',
      'Double',
      'Bool',
      'Char',
      'Short',
      'BigInt',
      'Byte',
    ]);
  });

  await test.step('Sort Descending', async () => {
    await page.getByRole('button', { name: 'Sort descending' }).click();

    await expectColumnHeaderNames(grid, [
      'String',
      'Short',
      'Long',
      'Int',
      'Float',
      'Double',
      'Char',
      'Byte',
      'Bool',
      'BigInt',
      'BigDec',
    ]);
  });

  await test.step('Sort Ascending', async () => {
    await page.getByRole('button', { name: 'Sort ascending' }).click();

    await expectColumnHeaderNames(grid, [
      'BigDec',
      'BigInt',
      'Bool',
      'Byte',
      'Char',
      'Double',
      'Float',
      'Int',
      'Long',
      'Short',
      'String',
    ]);
  });

  await test.step('Hide Selected', async () => {
    await page.getByRole('button', { name: 'Hide Selected' }).click();

    await expectColumnHeaderNames(grid, [
      'BigInt',
      'Bool',
      'Byte',
      'Char',
      'Double',
      'Float',
      'Int',
      'Long',
      'Short',
      'String',
    ]);
  });

  await test.step('Reset', async () => {
    await page.getByRole('button', { name: 'Reset' }).click();

    await expectColumnHeaderNames(grid, ALL_COLUMNS);
  });

  const dropIndicator = page
    .locator('.visibility-ordering-list')
    .locator('.dh-marching-ants');
  await test.step('Drag', async () => {
    const floatOption = page.getByRole('button', {
      name: 'Toggle visibility Float',
    });
    const intOption = page.getByRole('button', {
      name: 'Toggle visibility Int',
    });
    await floatOption.click();
    await page.mouse.wheel(0, -1000); // Scroll to top of the menu so webkit doesn't auto scroll and drop incorrectly
    await dragComponent(floatOption, intOption, dropIndicator, 0, 20);

    await expectColumnHeaderNames(grid, [
      'String',
      'Float',
      'Int',
      'Long',
      'Double',
      'Bool',
      'Char',
      'Short',
      'BigDec',
      'BigInt',
      'Byte',
    ]);
  });

  await test.step('Create Group', async () => {
    const stringOption = page.getByRole('button', {
      name: 'Toggle visibility String',
    });
    await stringOption.click();
    await page.getByRole('button', { name: 'Group' }).click();
    await page.getByPlaceholder('Group Name').click();
    await page.keyboard.type('test');
    await page.keyboard.press('Enter');

    const longOption = page.getByRole('button', {
      name: 'Toggle visibility Long',
    });
    await dragComponent(longOption, stringOption, dropIndicator);

    await expectColumnHeaderNames(grid, [
      'Long',
      'String',
      'Float',
      'Int',
      'Double',
      'Bool',
      'Char',
      'Short',
      'BigDec',
      'BigInt',
      'Byte',
    ]);
    await expect.poll(() => getColumnHeaderGroupNames(grid)).toEqual(['test']);
    await expectGroupSpans(grid, 'test', 'Long', 'String');

    // Edit Group Name
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.keyboard.type('new_test');
    await page.keyboard.press('Enter');

    await expect
      .poll(() => getColumnHeaderGroupNames(grid))
      .toEqual(['new_test']);
    await expectGroupSpans(grid, 'new_test', 'Long', 'String');

    // Delete Group
    await page
      .getByRole('button', { name: 'Delete group', exact: true })
      .click();

    await expect.poll(() => getColumnHeaderGroupNames(grid)).toEqual([]);
    await expectColumnHeaderNames(grid, [
      'Long',
      'String',
      'Float',
      'Int',
      'Double',
      'Bool',
      'Char',
      'Short',
      'BigDec',
      'BigInt',
      'Byte',
    ]);
  });

  await test.step('Toggle Visibility', async () => {
    await page
      .getByRole('button', { name: 'Toggle visibility Double' })
      .getByRole('button', { name: 'Toggle visibility' })
      .click();

    await expectColumnHeaderNames(grid, [
      'Long',
      'String',
      'Float',
      'Int',
      'Bool',
      'Char',
      'Short',
      'BigDec',
      'BigInt',
      'Byte',
    ]);
  });
});

test('custom column', async ({ page, browserName }) => {
  const grid = getGrid(page);

  await openTableOption(page, 'Custom Columns');

  await test.step('Create custom column', async () => {
    const columnName = page.getByPlaceholder('Column Name');
    await expect(columnName).toHaveCount(1);
    await columnName.click();
    await page.keyboard.type('Test');

    const columnFormula = page.locator(
      '.input-editor-wrapper .editor-container'
    );
    await expect(columnFormula).toHaveCount(1);
    await expect(columnFormula.locator('.monaco-editor')).toBeVisible();
    await columnFormula.click();
    await page.keyboard.type('Double * 2');
  });

  const addColumnButton = page.getByRole('button', {
    name: 'Add Another Column',
  });
  const saveButton = page.getByRole('button', { name: 'Save Column' });

  await test.step('Create 2nd custom columns from 1st', async () => {
    await addColumnButton.click();

    const newColumnName = page.getByPlaceholder('Column Name').nth(1);
    await newColumnName.click();
    await page.keyboard.type('Test2');

    const newColumnFormula = page
      .locator('.input-editor-wrapper .editor-container')
      .nth(1);
    await expect(newColumnFormula.locator('.monaco-editor')).toBeVisible();
    await newColumnFormula.click();
    await page.keyboard.type('Test * 2');

    await saveButton.click();

    await waitForLoadingDone(page);
    await expectColumnHeaderNames(grid, [...ALL_COLUMNS, 'Test', 'Test2']);
    // Test=Double*2 and Test2=Test*2, and Double is null in row 0
    await expectColumnCellTexts(grid, 'Test', ['', '1,998.0000', '5,994.0000']);
    await expectColumnCellTexts(grid, 'Test2', [
      '',
      '3,996.0000',
      '11,988.0000',
    ]);
  });

  await test.step('Delete', async () => {
    const deleteLastColumnButton = page
      .getByRole('button', { name: 'Delete custom column' })
      .nth(1);
    await deleteLastColumnButton.click();
    await saveButton.click();

    await waitForLoadingDone(page);
    await expectColumnHeaderNames(grid, [...ALL_COLUMNS, 'Test']);
    await expectColumnCellTexts(grid, 'Test', ['', '1,998.0000', '5,994.0000']);
  });

  await test.step('Drag', async () => {
    if (browserName === 'webkit') return;

    await addColumnButton.click();

    const dragColumn = page.getByPlaceholder('Column Name').nth(1);
    await dragColumn.click();
    await page.keyboard.type('Drag');

    const dragColumnFormula = page
      .locator('.input-editor-wrapper .editor-container')
      .nth(1);
    await expect(dragColumnFormula.locator('.monaco-editor')).toBeVisible();
    await dragColumnFormula.click();
    await page.keyboard.type('String');

    await saveButton.click();
    await waitForLoadingDone(page);

    const dragButton = page
      .getByRole('button', { name: 'Drag column to re-order' })
      .nth(1);
    const panelAbove = page
      .getByRole('button', { name: 'Drag column to re-order' })
      .first();
    const dropIndicator = page
      .locator('.custom-column-builder-container')
      .locator('.dragging');

    await dragComponent(dragButton, panelAbove, dropIndicator, 0);

    await saveButton.click();

    await waitForLoadingDone(page);

    await expectColumnHeaderNames(grid, [...ALL_COLUMNS, 'Drag', 'Test']);
    await expectColumnCellTexts(grid, 'Drag', STRINGS);
    await expectColumnCellTexts(grid, 'Test', ['', '1,998.0000', '5,994.0000']);
  });
});

test('rollup rows and aggregate columns', async ({ page }) => {
  const grid = getGrid(page);

  await openTableOption(page, 'Rollup Rows');

  const stringColumn = page.getByRole('button', { name: 'String' });
  await test.step('Rollup column', async () => {
    expect(stringColumn).toBeTruthy();
    await stringColumn.dblclick();

    await waitForLoadingDone(page);
    await expectGridRowCount(grid, 12);
    await expectColumnHeaderNames(grid, ALL_COLUMNS);
    // The root row, then a row for each distinct String
    await expectColumnCellTexts(grid, 'String', ['', ...DISTINCT_STRINGS]);
    await expectColumnCellTexts(grid, 'Int', ['', '', '999', '2,997']);
  });

  await test.step('Expand constituent with non-aggregated columns visible', async () => {
    const gridCanvas = page.locator('.iris-grid .grid-wrapper');
    await gridCanvas.click({ position: { x: 10, y: 80 } });

    await waitForLoadingDone(page);
    await expectGridRowCount(grid, 21);
    // The a999 group expands to its 9 constituent rows
    await expectColumnCellTexts(grid, 'String', [
      '',
      'null',
      ...Array(10).fill('a999'),
      'a2997',
    ]);
    await expectColumnCellTexts(grid, 'Int', [
      '',
      '',
      '999',
      ...A999_INTS,
      '2,997',
    ]);
  });

  await test.step('Toggle non-aggregated columns', async () => {
    await page.getByText('Non-Aggregated Columns').click({ delay: 200 });

    await waitForLoadingDone(page);
    await expectGridRowCount(grid, 12);
    await expectColumnCellTexts(grid, 'String', ['', ...DISTINCT_STRINGS]);
    await expectColumnCellTexts(grid, 'Int', Array(12).fill(''));
  });

  await test.step('Expand constituent with non-aggregated columns hidden', async () => {
    const gridCanvas = page.locator('.iris-grid .grid-wrapper');
    await gridCanvas.click({ position: { x: 10, y: 80 } });

    await waitForLoadingDone(page);
    await expectGridRowCount(grid, 21);
    await expectColumnCellTexts(grid, 'String', [
      '',
      'null',
      ...Array(10).fill('a999'),
      'a2997',
    ]);
    // Only the constituent rows show the non-aggregated columns
    await expectColumnCellTexts(grid, 'Int', ['', '', '', ...A999_INTS, '']);
  });

  await test.step('Toggle constituents', async () => {
    await page.getByText('Constituents').click();

    await waitForLoadingDone(page);
    await expectGridRowCount(grid, 12);
    await expectColumnHeaderNames(grid, ['String']);
    await expectColumnCellTexts(grid, 'String', ['', ...DISTINCT_STRINGS]);
  });

  await test.step('Rollup another column', async () => {
    const intColumn = page.getByRole('button', { name: 'Int', exact: true });
    expect(intColumn).toBeTruthy();
    // Move mousee off the grid and ensure the hover state gets removed
    // This is a workaround for React 18 Chrome e2e failing here with the row still hovered after clicking in the side panel
    await page.mouse.move(300, 0, { steps: 10 });
    await intColumn.dblclick();

    await waitForLoadingDone(page);
    await expectColumnHeaderNames(grid, ['Group', 'String', 'Int']);
    await expectColumnCellTexts(grid, 'Group', [
      '',
      '',
      ...DISTINCT_STRINGS.slice(1),
    ]);
    await page.pause();
  });

  await test.step('Rollup a double column', async () => {
    const doubleColumn = page.getByRole('button', {
      name: 'Double',
      exact: true,
    });
    expect(doubleColumn).toBeTruthy();
    await doubleColumn.dblclick();

    await waitForLoadingDone(page);
    await expectColumnHeaderNames(grid, ['Group', 'String', 'Int', 'Double']);
    await expectColumnCellTexts(grid, 'Group', [
      '',
      '',
      ...DISTINCT_STRINGS.slice(1),
    ]);
  });

  await test.step('Aggregate columns', async () => {
    await page.getByText('Constituents').click();
    await page.getByText('Non-Aggregated Columns').click();

    await page.getByTestId('btn-page-back').click();
    await openTableOption(page, 'Aggregate Columns');
    await page.getByRole('button', { name: 'Add Aggregation' }).click();

    await waitForLoadingDone(page);
    await expectGridRowCount(grid, 12);
    await expectColumnHeaderNames(grid, [
      'Group',
      'String',
      'Int',
      'Double',
      'Int_Sum',
      'Long',
      'Float',
      'Double_Sum',
      'Short',
      'BigDec',
      'BigInt',
      'Byte',
      'Bool',
      'Char',
    ]);
    await expectColumnCellTexts(grid, 'Int_Sum', [
      '337,662',
      '20,979',
      '168,831',
      '2,997',
    ]);
  });

  await test.step('Expand constituent with aggregations applied', async () => {
    const gridCanvas = page.locator('.iris-grid .grid-wrapper');
    await gridCanvas.click({ position: { x: 10, y: 80 } });

    await waitForLoadingDone(page);
    await expectGridRowCount(grid, 21);
    // The a999 group expands to its Int groups, one per constituent
    await expectColumnCellTexts(grid, 'Group', [
      '',
      '',
      'a999',
      ...A999_INTS,
      'a2997',
    ]);
    await expectColumnCellTexts(grid, 'Int_Sum', [
      '337,662',
      '20,979',
      '168,831',
      ...A999_INTS,
      '2,997',
    ]);
  });

  await test.step('Edit aggregated columns', async () => {
    await page
      .getByRole('button', { name: 'Edit Columns', exact: true })
      .click();

    // Scoped to the sidebar, as the grid describes its column headers in the DOM too
    const locator = page
      .locator('.table-sidebar')
      .getByText('Double', { exact: true });
    // Sometimes this becomes flaky presumably because of the animation
    // or some React inner workings causing 2 elements to briefly exist.
    // They are identical except their label ID assigned by the component we use.
    // Waiting for only 1 to exist should hopefully fix flakiness.
    await expect(locator).toHaveCount(1);
    await locator.click();
    await waitForLoadingDone(page);
    // Double is no longer summed
    await expectColumnHeaderNames(grid, [
      'Group',
      'String',
      'Int',
      'Double',
      'Int_Sum',
      'Long',
      'Float',
      'Short',
      'BigDec',
      'BigInt',
      'Byte',
      'Bool',
      'Char',
    ]);
    await expectColumnCellTexts(grid, 'Int_Sum', [
      '337,662',
      '20,979',
      '168,831',
      '2,997',
    ]);
  });

  await test.step('Reset aggregated columns', async () => {
    await page.getByRole('button', { name: 'Reset' }).click();

    await waitForLoadingDone(page);
    await expectColumnHeaderNames(grid, [
      'Group',
      'String',
      'Int',
      'Double',
      'Int_Sum',
      'Long',
      'Float',
      'Double_Sum',
      'Short',
      'BigDec',
      'BigInt',
      'Byte',
      'Bool',
      'Char',
    ]);
    await expectColumnCellTexts(grid, 'Double_Sum', [
      'NaN',
      '20,979.0000',
      '-∞',
      '2,997.0000',
    ]);
  });
});

test('advanced settings', async ({ page }) => {
  const table2Name = generateVarName('t2');
  const table2 = getGrid(page, 1);

  await test.step('create 2nd table', async () => {
    const consoleInput = page.locator('.console-input');

    const command = makeTableCommand(table2Name, TableTypes.AllTypes);

    await pasteInMonaco(consoleInput, command);
    await page.keyboard.press('Enter');
  });

  await test.step('drag table to new panel', async () => {
    // opening up this menu makes it easier to drag to that corner
    await page
      .getByTestId('btn-iris-grid-settings-button-table')
      .first()
      .click();

    const table = page
      .locator('.lm_tab')
      .filter({ has: page.getByText(table2Name) });
    const target = page.getByText('Command History');
    const dropIndicator = page.locator('.lm_dragProxy');
    await dragComponent(table, target, dropIndicator, 300);

    await page.getByTestId('btn-page-close').nth(1).click();
    await page.getByTestId('btn-page-close').first().click();

    await waitForLoadingDone(page);
  });

  await test.step('add input filter to int column', async () => {
    await page.getByRole('button', { name: 'Controls' }).click();

    const inputFilter = page.getByRole('button', { name: 'Input Filter' });
    const target = page.getByText('Command History');
    const dropIndicator = page.locator('.lm_dragProxy');
    await dragComponent(inputFilter, target, dropIndicator);

    await page.getByRole('button', { name: 'Panels' }).click();
  });

  await test.step('add linker filter to string column', async () => {
    await page.getByRole('button', { name: 'Controls' }).click();
    await page.getByRole('button', { name: 'Linker' }).click();

    // Note: do not have to drag to use linker filter I just wanted it in this position
    const firstStringCol = page.locator('.iris-grid .grid-wrapper').first();
    await firstStringCol.click({ position: { x: 20, y: 10 } });
    const secondStringCol = page.locator('.iris-grid .grid-wrapper').nth(1);
    await secondStringCol.click({
      position: { x: 20, y: 10 },
    });

    await page
      .locator('.linker-toast-dialog')
      .getByRole('button', { name: 'Done' })
      .click();
  });

  await test.step('use linker filter', async () => {
    await page
      .locator('.iris-grid .grid-wrapper')
      .first()
      .dblclick({
        position: { x: 20, y: 60 },
      });

    await waitForLoadingDone(page, 1);
  });

  await test.step('use input filter', async () => {
    await page.getByRole('combobox').selectOption({ label: 'Int' });
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByPlaceholder('Enter value...')).toHaveCount(1);
    await page.getByPlaceholder('Enter value...').click();
    await page.keyboard.type('>1000');
    await expect(page.getByPlaceholder('Enter value...')).toHaveValue('>1000');

    await waitForLoadingDone(page);
    await waitForLoadingDone(page, 1);

    await expectGridRowCount(table2, 8);
    await expectColumnCellTexts(table2, 'String', Array(8).fill('a999'));
    await expectColumnCellTexts(table2, 'Int', A999_INTS.slice(1));
  });

  await test.step('toggle control setting', async () => {
    const tableOperationsMenu = page
      .locator('data-testid=btn-iris-grid-settings-button-table')
      .nth(1);
    await tableOperationsMenu.click();

    await expect(page.locator('.table-sidebar')).toHaveCount(1);

    await openTableOption(page, 'Advanced Settings');
    await page
      .getByText(
        'Clear current table filters before applying new filters from a control'
      )
      .click();
    await page.getByTestId('btn-page-close').click();
  });

  await test.step('use input filter', async () => {
    await expect(page.getByPlaceholder('Enter value...')).toHaveCount(1);
    await page.getByPlaceholder('Enter value...').fill('>5000');
    await expect(page.getByPlaceholder('Enter value...')).toHaveValue('>5000');

    await waitForLoadingDone(page);
    await waitForLoadingDone(page, 1);

    await expectGridRowCount(table2, 15);
    await expectColumnCellTexts(table2, 'Int', ['6,993', '8,991', '10,989']);
  });

  await test.step('use linker filter', async () => {
    await page
      .locator('.iris-grid .grid-wrapper')
      .first()
      .dblclick({
        position: { x: 20, y: 60 },
      });

    await waitForLoadingDone(page, 1);

    await expectGridRowCount(table2, 7);
    await expectColumnCellTexts(table2, 'String', Array(7).fill('a999'));
    await expectColumnCellTexts(table2, 'Int', A999_INTS.slice(2));
  });

  await test.step('toggle linker setting', async () => {
    const tableOperationsMenu = page
      .locator('data-testid=btn-iris-grid-settings-button-table')
      .nth(1);
    await tableOperationsMenu.click();

    await expect(page.locator('.table-sidebar')).toHaveCount(1);

    await openTableOption(page, 'Advanced Settings');
    await page
      .getByText(
        'Clear current table filters before applying new filters from an incoming link filter'
      )
      .click();
    await page.getByTestId('btn-page-close').click();
  });

  await test.step('use linker filter', async () => {
    await page
      .locator('.iris-grid .grid-wrapper')
      .first()
      .dblclick({
        position: { x: 20, y: 60 },
      });

    await waitForLoadingDone(page, 1);

    await expectGridRowCount(table2, 9);
    await expectColumnCellTexts(table2, 'String', Array(9).fill('a999'));
    await expectColumnCellTexts(table2, 'Int', A999_INTS);
  });
});
