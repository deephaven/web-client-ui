import { test, expect, type Page } from '@playwright/test';
import { expectColumnCellTexts } from '@deephaven/playwright-grid';
import {
  expectContextMenus,
  expectGridRowCount,
  getGrid,
  gotoPage,
  openTable,
} from './utils';

const rowHeight = 19;
const columnHeight = 30;
const filterHeight = 35;

// DEBUG2 so the IrisGrid filter, viewport, and model update logs are captured
const DIAGNOSTIC_LOG_LEVEL = 4;

// Globals exposed by @deephaven/log's logInit in the app
type LogWindow = Window & {
  DHLog?: { setLogLevel: (level: number) => void };
  DHLogHistory?: { getFormattedHistory: () => string };
};

/**
 * Raise the app log level so a failing run records the grid's filter and
 * viewport history. The production build only records INFO and above.
 */
async function enableDiagnosticLogging(page: Page) {
  await page.evaluate(level => {
    (window as LogWindow).DHLog?.setLogLevel(level);
  }, DIAGNOSTIC_LOG_LEVEL);
}

test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) {
    return;
  }
  const logHistory = await page
    .evaluate(
      () => (window as LogWindow).DHLogHistory?.getFormattedHistory() ?? ''
    )
    .catch((e: unknown) => `Unable to read log history: ${e}`);
  await testInfo.attach('app-log-history', {
    body: logHistory,
    contentType: 'text/plain',
  });
});

async function waitForLoadingDone(
  page: Page,
  loadingLocator = '.iris-grid .iris-grid-loading-status'
) {
  await expect(page.locator(loadingLocator)).toHaveCount(0);
}

async function getGridLocation(page: Page) {
  const grid = await page.locator('.iris-grid-panel .iris-grid');
  const gridLocation = await grid.boundingBox();
  expect(gridLocation).not.toBeNull();
  return gridLocation;
}

async function filterAndExpect(
  page: Page,
  gridLocation: {
    x: number;
    y: number;
    width: number;
    height: number;
  },
  filterType: string,
  expected: string[]
) {
  await test.step('Select first 3 rows', async () => {
    const x = gridLocation.x + 5;
    const y =
      gridLocation.y + 1 + columnHeight + filterHeight + 0.5 * rowHeight;
    await page.mouse.click(x, y);

    await page.keyboard.down('Shift');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.up('Shift');

    await page.mouse.click(x, y, { button: 'right' });
    await expectContextMenus(page, 1);
  });

  await test.step('Apply filter', async () => {
    await page.getByRole('button', { name: 'Filter by Values' }).hover();
    await expectContextMenus(page, 2);
    await page.getByRole('button', { name: filterType, exact: true }).click();
    await waitForLoadingDone(page, '.iris-grid-loading-status-bar');
    const grid = getGrid(page);
    await expectGridRowCount(grid, expected.length);
    await expectColumnCellTexts(grid, 'MultiselectTestData', expected);
  });

  await test.step('Reset filter', async () => {
    await page.keyboard.down('ControlOrMeta');
    await page.keyboard.press('E');
    await page.keyboard.up('ControlOrMeta');
    await waitForLoadingDone(page, '.iris-grid-loading-status-bar');
  });
}

// these are select filters that do not do multiselect
function runSpecialSelectFilter(
  columnType: 'null' | 'empty' | 'bool',
  expectedButtons: string[]
) {
  test(`select ${columnType} filters`, async ({ page }) => {
    await gotoPage(page, '');
    await openTable(page, `multiselect_${columnType}`);
    const gridLocation = await getGridLocation(page);
    if (gridLocation === null) {
      throw new Error('Grid location is null');
    }

    await page.mouse.click(
      gridLocation.x + 1,
      gridLocation.y + 1 + columnHeight,
      { button: 'right' }
    );
    await expectContextMenus(page, 1);

    await page.getByRole('button', { name: 'Filter by Value' }).hover();
    await expectContextMenus(page, 2);
    await Promise.all(
      expectedButtons.map(async button => {
        await expect(page.getByRole('button', { name: button })).toBeVisible();
      })
    );
  });
}

function runMultiSelectFilter(
  columnType: 'datetime' | 'char' | 'number' | 'string',
  filters: { filter: string; name: string; expected: string[] }[]
) {
  test(`multiselect ${columnType} filters`, async ({ page }) => {
    await gotoPage(page, '');
    await enableDiagnosticLogging(page);
    await openTable(page, `multiselect_${columnType}`);
    const gridLocation = await getGridLocation(page);
    if (gridLocation === null) {
      throw new Error('Grid location is null');
    }

    // activate the quick filter to get that text as well
    await test.step('Show quick filter step', async () => {
      // Click the tab above the grid to focus the panel
      await page.mouse.click(gridLocation.x + 1, gridLocation.y - 1);
      await page.keyboard.down('ControlOrMeta');
      await page.keyboard.press('F');
      await page.keyboard.up('ControlOrMeta');
      await expect(
        page.locator('.iris-grid-input-autosized-wrapper')
      ).toHaveCount(1);
    });

    /* eslint-disable no-await-in-loop */
    for (let i = 0; i < filters.length; i += 1) {
      await test.step(`Filter ${filters[i].name}`, async () => {
        await filterAndExpect(
          page,
          gridLocation,
          filters[i].filter,
          filters[i].expected
        );
      });
    }
    /* eslint-enable no-await-in-loop */
  });
}

// null, empty string, and bool, where
runSpecialSelectFilter('null', ['is null', 'is not null']);
runSpecialSelectFilter('empty', ['is empty string', 'is not empty string']);
runSpecialSelectFilter('bool', ['true', 'false', 'is null', 'is not null']);

// the other types, filtered by the values in the first 3 rows
// Null values are shown as an empty cell, except in string columns
runMultiSelectFilter('string', [
  // A, ABA, null
  { name: 'is', filter: 'text is exactly', expected: ['A', 'ABA'] },
  {
    name: 'not-is',
    filter: 'text is not exactly',
    expected: [
      'null',
      'ABABA',
      'AA',
      'ABAA',
      'AABA',
      'a',
      'aba',
      'ababa',
      'aa',
      'abaa',
      'aaba',
    ],
  },
  {
    name: 'contains',
    filter: 'text contains',
    expected: ['A', 'ABA', 'ABABA', 'AA', 'ABAA', 'AABA'],
  },
  {
    name: 'not-contains',
    filter: 'text does not contain',
    expected: ['null', 'a', 'aba', 'ababa', 'aa', 'abaa', 'aaba'],
  },
  {
    name: 'starts',
    filter: 'text starts with',
    expected: ['A', 'ABA', 'ABABA', 'AA', 'ABAA', 'AABA'],
  },
  {
    name: 'ends',
    filter: 'text ends with',
    expected: ['A', 'ABA', 'ABABA', 'AA', 'ABAA', 'AABA'],
  },
]);
runMultiSelectFilter('number', [
  // 1, 2, null
  { name: 'equal', filter: 'is equal to', expected: ['1.0000', '2.0000'] },
  {
    name: 'not-equal',
    filter: 'is not equal to',
    expected: ['', '3.0000', '4.0000', '0.0000', '-1.1000', '1.1000'],
  },
  { name: 'greater', filter: 'greater than', expected: ['3.0000', '4.0000'] },
  {
    name: 'greater-eq',
    filter: 'greater than or equal to',
    expected: ['2.0000', '3.0000', '4.0000'],
  },
  { name: 'less', filter: 'less than', expected: ['', '0.0000', '-1.1000'] },
  {
    name: 'less-eq',
    filter: 'less than or equal to',
    expected: ['1.0000', '', '0.0000', '-1.1000'],
  },
]);
runMultiSelectFilter('datetime', [
  // 2021-06-02, 2021-06-03, null
  {
    name: 'is',
    filter: 'date is',
    expected: ['2021-06-02T08:00:02.000', '2021-06-03T08:00:03.000'],
  },
  {
    name: 'not-is',
    filter: 'date is not',
    expected: ['', '2021-06-04T08:00:04.000', '2021-06-01T08:00:01.000'],
  },
  {
    name: 'before',
    filter: 'date is before',
    expected: ['', '2021-06-01T08:00:01.000'],
  },
  {
    name: 'before-eq',
    filter: 'date is before or equal',
    expected: ['2021-06-02T08:00:02.000', '', '2021-06-01T08:00:01.000'],
  },
  {
    name: 'after',
    filter: 'date is after',
    expected: ['2021-06-04T08:00:04.000'],
  },
  {
    name: 'after-eq',
    filter: 'date is after or equal',
    expected: ['2021-06-03T08:00:03.000', '2021-06-04T08:00:04.000'],
  },
]);

// misc tests
test('char formatting, non selected right click, preview formatting', async ({
  page,
}) => {
  await gotoPage(page, '');
  await openTable(page, 'multiselect_char');
  const gridLocation = await getGridLocation(page);
  if (gridLocation === null) return;

  // select row 2, 4
  await page.keyboard.down('ControlOrMeta');
  await page.mouse.click(
    gridLocation.x + 1,
    gridLocation.y + 1 + columnHeight + rowHeight
  );
  await page.mouse.click(
    gridLocation.x + 1,
    gridLocation.y + 1 + columnHeight + rowHeight * 3
  );
  await page.keyboard.up('ControlOrMeta');

  await page.mouse.click(
    gridLocation.x + 1,
    gridLocation.y + 1 + columnHeight,
    { button: 'right' }
  );
  await page.getByRole('button', { name: 'Filter by Value' }).hover();
  await expect(page.getByText('"a"', { exact: true })).toHaveCount(1);
});
