import { test, expect, type Page } from '@playwright/test';
import {
  clickCell,
  clickColumnHeader,
  expectColumnCellTexts,
} from '@deephaven/playwright-grid';
import {
  expectContextMenus,
  expectGridRowCount,
  getGrid,
  gotoPage,
  openTable,
  waitForLoadingDone,
} from './utils';

/**
 * Which rows the text filters keep: quick filters, advanced filters and the
 * cell context menu's "text starts with" / "text ends with". Pins down their
 * behavior so that changing how they're built (from `invoke` formulas to
 * built-in filters) can be checked against it.
 *
 * The rows are `text_filter_table` in `docker-scripts/data/app.d/common_tables.py`.
 */

const COLUMN = 'Name';
const NULL = 'null';
/** Contains "Alpha" only after a newline, which "does not contain" must still see */
const MULTI_LINE = 'line one\nAlpha two';

const ALL = [
  'Alpha',
  'ALPHA beta',
  'alphabet',
  'Alpha Soup',
  'tail Alpha',
  'tail alpha',
  'Beta',
  'a.b',
  'aXb',
  'Price (USD)',
  '50% done',
  MULTI_LINE,
  NULL,
];

/** Rows containing "alpha", in any case */
const CONTAINS_ALPHA = [
  'Alpha',
  'ALPHA beta',
  'alphabet',
  'Alpha Soup',
  'tail Alpha',
  'tail alpha',
  MULTI_LINE,
];

/** Rows starting with "alpha", in any case */
const STARTS_WITH_ALPHA = ['Alpha', 'ALPHA beta', 'alphabet', 'Alpha Soup'];

/** Rows ending with "alpha", in any case */
const ENDS_WITH_ALPHA = ['Alpha', 'tail Alpha', 'tail alpha'];

/** All rows except the given ones, in table order; includes the null row */
function allExcept(values: string[]): string[] {
  return ALL.filter(value => !values.includes(value));
}

async function expectRows(page: Page, expected: string[]): Promise<void> {
  await waitForLoadingDone(page);
  const grid = getGrid(page);
  await expectGridRowCount(grid, expected.length);
  if (expected.length > 0) {
    await expectColumnCellTexts(grid, COLUMN, expected);
  }
}

async function clearFilters(page: Page): Promise<void> {
  await getGrid(page).locator('.grid-wrapper').click();
  await page.keyboard.press('ControlOrMeta+e');
  await expectRows(page, ALL);
}

/** Header height, and the quick filter bar's height, as in table-multiselect.spec.ts */
const COLUMN_HEADER_HEIGHT = 30;
const FILTER_BAR_HEIGHT = 35;

/**
 * Whether this test has shown the quick filter bar. It's drawn on the canvas, so
 * there's no element to check, and the shortcut toggles it.
 */
let isFilterBarShown = false;

/** Types a quick filter into the first column's filter bar cell */
async function setQuickFilter(page: Page, text: string): Promise<void> {
  const grid = getGrid(page);
  if (!isFilterBarShown) {
    // Shows the quick filter bar and focuses the first column's filter
    await grid.locator('.grid-wrapper').click();
    await page.keyboard.press('ControlOrMeta+f');
    isFilterBarShown = true;
  } else {
    // The input closes once a filter is applied; clicking the cell reopens it
    await grid.locator('canvas.grid-canvas').click({
      position: { x: 20, y: COLUMN_HEADER_HEIGHT + FILTER_BAR_HEIGHT / 2 },
    });
  }
  const input = page.locator('.iris-grid-input-field');
  await expect(input).toBeFocused();
  await input.fill(text);
  await input.press('Enter');
}

async function setAdvancedFilter(
  page: Page,
  operator: string,
  value: string
): Promise<void> {
  await clickColumnHeader(getGrid(page), COLUMN, { button: 'right' });
  await expectContextMenus(page, 1);
  await page.getByRole('button', { name: 'Advanced Filters' }).click();
  const creator = page.locator('.advanced-filter-creator');
  await expect(creator).toBeVisible();
  await creator.locator('select').first().selectOption({ label: operator });
  await creator.getByPlaceholder('Enter value').fill(value);
  await creator.getByRole('button', { name: 'Done' }).click();
  await expect(creator).toHaveCount(0);
}

async function cellFilter(
  page: Page,
  row: number,
  filter: string
): Promise<void> {
  await clickCell(getGrid(page), COLUMN, row, { button: 'right' });
  await expectContextMenus(page, 1);
  await page.getByRole('button', { name: 'Filter by Value' }).hover();
  await expectContextMenus(page, 2);
  await page.getByRole('button', { name: filter, exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  isFilterBarShown = false;
  await gotoPage(page, '');
  await openTable(page, 'text_filter_table');
  await expectRows(page, ALL);
});

test('quick filters match case-insensitively and literally', async ({
  page,
}) => {
  const cases: [string, string[]][] = [
    // The grid shows the previous filter's rows until the next one applies, so
    // each case expects different rows from the one before it
    ['~alpha', CONTAINS_ALPHA],
    ['!~alpha', allExcept(CONTAINS_ALPHA)],
    ['~ALPHA', CONTAINS_ALPHA],
    ['alpha*', STARTS_WITH_ALPHA],
    ['*alpha', ENDS_WITH_ALPHA],
    ['!=alpha*', allExcept(STARTS_WITH_ALPHA)],
    ['!=*alpha', allExcept(ENDS_WITH_ALPHA)],
    // Regex characters match themselves
    ['~a.b', ['a.b']],
    ['~(usd)', ['Price (USD)']],
    ['~50%', ['50% done']],
    ['price (*', ['Price (USD)']],
    ['*(usd)', ['Price (USD)']],
    // Nothing matches
    ['~gamma', []],
    // The last row is a real null: the quick filter "null" means is null
    ['null', [NULL]],
  ];
  for (let i = 0; i < cases.length; i += 1) {
    const [filter, expected] = cases[i];
    // eslint-disable-next-line no-await-in-loop
    await test.step(filter, async () => {
      await setQuickFilter(page, filter);
      await expectRows(page, expected);
    });
  }
});

test('advanced filters match case-insensitively and literally', async ({
  page,
}) => {
  const cases: [string, string, string[]][] = [
    ['contains', 'ALPHA', CONTAINS_ALPHA],
    ['does not contain', 'alpha', allExcept(CONTAINS_ALPHA)],
    ['starts with', 'alpha', STARTS_WITH_ALPHA],
    ['ends with', 'ALPHA', ENDS_WITH_ALPHA],
    ['contains', 'a.b', ['a.b']],
    ['starts with', 'price (', ['Price (USD)']],
    ['ends with', '(usd)', ['Price (USD)']],
  ];
  for (let i = 0; i < cases.length; i += 1) {
    const [operator, value, expected] = cases[i];
    // eslint-disable-next-line no-await-in-loop
    await test.step(`${operator} ${value}`, async () => {
      await setAdvancedFilter(page, operator, value);
      await expectRows(page, expected);
      await clearFilters(page);
    });
  }
});

// table-multiselect.spec.ts covers the cell menu's case sensitivity; this
// checks that regex characters in the cell value match literally, and that
// "does not contain" excludes a multi-line value
test('cell menu text filters match literally and across lines', async ({
  page,
}) => {
  await cellFilter(page, ALL.indexOf('a.b'), 'text starts with');
  await expectRows(page, ['a.b']);
  await clearFilters(page);

  await cellFilter(page, ALL.indexOf('Price (USD)'), 'text ends with');
  await expectRows(page, ['Price (USD)']);
  await clearFilters(page);

  // Case-sensitive, so only the rows with "Alpha" are excluded
  await cellFilter(page, ALL.indexOf('Alpha'), 'text does not contain');
  await expectRows(
    page,
    allExcept(['Alpha', 'Alpha Soup', 'tail Alpha', MULTI_LINE])
  );
});
