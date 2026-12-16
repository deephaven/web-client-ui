import {
  type Locator,
  expect,
  type Page,
  chromium,
  firefox,
  webkit,
} from '@playwright/test';
import os from 'node:os';
import {
  type ColumnRef,
  getCellBackgroundColor,
  getGridDescription,
  getVisibleRows,
} from '@deephaven/playwright-grid';

export const HIDE_FROM_E2E_TESTS_CLASS = 'hide-from-e2e-tests';

export enum TableTypes {
  Number,
  StringAndNumber,
  AllTypes,
}

type TableNames =
  | 'all_types'
  | 'perf_all_types_big'
  | 'perf_long_strings'
  | 'perf_huge_strings'
  | 'simple_plot'
  | 'simple_table'
  | 'simple_table_empty'
  | 'simple_table_header_group'
  | 'simple_table_header_group_hide'
  | 'keyed_table'
  | 'double_and_string'
  | 'ordered_int_and_offset'
  | 'trig_table'
  | 'multiselect_null'
  | 'multiselect_empty'
  | 'multiselect_bool'
  | 'multiselect_datetime'
  | 'multiselect_char'
  | 'multiselect_number'
  | 'multiselect_string'
  | 'text_filter_table';

type PlotNames = 'simple_plot' | 'trig_figure';

type PanelNames = TableNames | PlotNames;

export async function gotoPage(
  page: Page,
  url: string,
  options?: {
    referer?: string;
    timeout?: number;
    waitUntil?: 'load' | 'domcontentloaded' | 'networkidle' | 'commit';
  }
): Promise<void> {
  await page.goto(url, options);
  // A restoring panel shows several spinners at once (e.g. the panel and the
  // lazy grid). `not.toBeVisible` throws a strict mode violation for that, so
  // wait for all of them to be gone instead.
  await expect(
    page.getByRole('progressbar', { name: 'Loading...', exact: true })
  ).toHaveCount(0);
}

/**
 * Opens an object loaded from application mode
 * @param page
 * @param type Either 'table' or 'plot'
 * @param name Name of the table or plot
 */
async function openPanel(page: Page, name: PanelNames): Promise<void> {
  const search = page.getByPlaceholder('Find Table, Plot or Widget');

  // The panels menu closes when it loses focus and its list fills in after load, so retry the whole sequence
  await expect(async () => {
    // The button toggles the menu, so only click it when the menu is closed
    if (!(await search.isVisible())) {
      await page
        .getByRole('button', { name: 'Panels' })
        .click({ timeout: 5000 });
    }
    await search.fill(name, { timeout: 5000 });
    await page
      .getByTestId(`panel-list-item-${name}-button`)
      .click({ timeout: 5000 });
  }).toPass({ timeout: 45000 });
}

/**
 * Opens a table loaded from application mode
 * @param page
 * @param name Name of the table
 * @param waitForLoadFinished Whether to wait for the table to finish loading
 */
export async function openTable(
  page: Page,
  name: TableNames,
  waitForLoadFinished = true
): Promise<void> {
  const panelCount = await page.locator('.iris-grid-panel').count();
  const panelsBefore = await page.locator('.iris-grid-panel').all();
  await openPanel(page, name);

  if (waitForLoadFinished) {
    await expect(page.locator('.iris-grid-panel')).toHaveCount(panelCount + 1);
    const panelsAfter = await page.locator('.iris-grid-panel').all();
    const newPanel = panelsAfter.find(panel => !panelsBefore.includes(panel));
    if (newPanel == null) {
      throw new Error('New panel not found');
    }
    await expect(newPanel.locator('canvas')).toHaveCount(1);
    await expect(newPanel.locator('.loading-spinner')).toHaveCount(0);
    await expect(
      newPanel.locator('.iris-grid .iris-grid-loading-status')
    ).toHaveCount(0);
    await expect(newPanel.locator('.grid-wrapper')).toHaveCount(panelCount + 1);
    // Wait for the loading overlay to fade out and be removed from the DOM
    await expect(newPanel.locator('.iris-panel-message-overlay')).toHaveCount(
      0
    );
  }
}

/**
 * Opens a plot loaded from application mode
 * @param page
 * @param name Name of the plot
 */
export async function openPlot(
  page: Page,
  name: PlotNames,
  waitForLoadFinished = true
): Promise<void> {
  const panelCount = await page.locator('.chart-panel-container').count();
  await openPanel(page, name);

  if (waitForLoadFinished) {
    await expect(page.locator('.chart-panel-container')).toHaveCount(
      panelCount + 1
    );
    await expect(
      page.locator('.chart-panel-container .loading-spinner')
    ).toHaveCount(0);
    await expect(
      page.locator('.chart-panel-container .chart-wrapper')
    ).toHaveCount(panelCount + 1);
  }
}

/**
 * Generate a unique Id
 * @param length Length to give id
 * @returns A unique valid id
 */
export function generateId(length = 21): string {
  let id = '';
  for (let i = 0; i < length; i += 1) {
    id += Math.random().toString(36).substr(2, 1);
  }
  return id;
}

/**
 * Generate a unique python variable name
 * @param prefix Prefix to give the variable name
 * @returns A unique string that is a valid python variable name
 */
export function generateVarName(prefix = 'v'): string {
  // Don't allow a `-` in variable names
  let id: string;
  do {
    id = generateId();
  } while (id.includes('-'));
  return `${prefix}_${id}`;
}

/**
 * Log browser type and version.
 * @param browser
 */
export async function logBrowserInfo(): Promise<void> {
  const launchers = [chromium, firefox, webkit];

  await Promise.all(
    launchers.map(async launcher => {
      const browser = await launcher.launch();
      // eslint-disable-next-line no-console
      console.log('Browser:', browser.browserType().name(), browser.version());
      return browser.close();
    })
  );
}

/**
 * Create a command that creates a table with three columns, x/y/z
 * @param tableName Name of the variable to assign the table to
 * @returns String of the command to create a table
 */
export function makeTableCommand(
  tableName = generateVarName('t'),
  type = TableTypes.Number
): string {
  switch (type) {
    case TableTypes.AllTypes:
      return (
        `from deephaven import empty_table, time_table
size = 20
scale = 999
${tableName} = empty_table(size).update([
"String=(i%11==0? null : ` +
        '`a`' +
        `+(int)(scale*(i%2==0? i+1 : 1)))",
"Int=(i%12==0 ? null : (int)(scale*(i*2-1)))",
"Long=(i%13==0 ? null : (long)(scale*(i*2-1)))",
"Float=(float)(i%14==0 ? null : i%10==0 ? 1.0F/0.0F: i%5==0 ? -1.0F/0.0F : (float) scale*(i*2-1))",
"Double=(double)(i%16==0 ? null : i%10==0 ? 1.0D/0.0D: i%5==0 ? -1.0D/0.0D : (double) scale*(i*2-1))",
"Bool = (i%17==0 ? null : (int)(i)%2==0)",
"Char = (i%18==0 ? null : new Character((char) (((26+i*i)%26)+97)) )",
"Short=(short)(i%19==0 ? null : (int)(scale*(i*2-1)))",
"BigDec=(i%21==0 ? null : new java.math.BigDecimal(scale*(i*2-1)))",
"BigInt=(i%22==0 ? null : new java.math.BigInteger(Integer.toString((int)(scale*(i*2-1)))))",
"Byte=(Byte)(i%19==0 ? null : new Byte( Integer.toString((int)(i))))",
])`
      );
    case TableTypes.StringAndNumber:
      return `from deephaven import new_table
from deephaven.column import string_col, double_col

${tableName} = new_table([
double_col("Doubles", [3.1, 5.45, -1.0, 1.0, 3.0, 4.20]),
string_col("Strings", ["Creating", "New", "Tables", "Tables", "New", "Creating"])
])`;
    case TableTypes.Number:
    default:
      return `from deephaven import empty_table
${tableName} = empty_table(100).update(["x=i", "y=Math.sin(i)", "z=Math.cos(i)"])`;
  }
}

/**
 * Types into monaco input and avoids autocomplete suggestions.
 * Clicks the monaco input provided to give it focus to start.
 * @param locator Locator to use for monaco editor
 * @param text Text to be typed, with carriage returns
 */
export async function typeInMonaco(
  locator: Locator,
  text: string
): Promise<void> {
  const page = locator.page();
  const splitByLine = text.split('\n');

  // Give the monaco editor focus so we can start typing
  await locator.click();
  for (let i = 0; i < splitByLine.length; i += 1) {
    /* eslint-disable no-await-in-loop */
    await page.keyboard.type(splitByLine[i]);
    // Pressing space and then backspace escapes any autocomplete suggestions that may appear
    // Pressing shift+Enter moves the cursor to a new line
    await page.keyboard.press(' ', { delay: 50 });
    await page.keyboard.press('Backspace', { delay: 50 });
    await page.keyboard.press('Shift+Enter', { delay: 50 });

    // Automatic indenting can screw up some of our commands, so delete any automatic indent - we'll put our own indent there with the copied command
    await page.keyboard.press('Shift+Home', { delay: 50 });
    await page.keyboard.press('Delete', { delay: 50 });
    /* eslint-enable no-await-in-loop */
  }
}

/**
 * Pastes text into a monaco input. The input will have focus after pasting.
 * @param locator Locator to use for monaco editor
 * @param text Text to be pasted
 */
export async function pasteInMonaco(
  locator: Locator,
  text: string
): Promise<void> {
  const page = locator.page();
  const isMac = os.platform() === 'darwin';
  const modifier = isMac ? 'Meta' : 'Control';

  // Create a hidden textarea with the contents to paste
  const inputId = await page.evaluate(async evalText => {
    const tempInput = document.createElement('textarea');
    tempInput.id = 'super-secret-temp-input-id';
    tempInput.value = evalText;
    tempInput.style.width = '0';
    tempInput.style.height = '0';
    document.body.appendChild(tempInput);
    tempInput.select();
    return tempInput.id;
  }, text);

  // Copy the contents of the textarea which was selected above
  await page.keyboard.press(`${modifier}+C`);

  // Remove the textarea
  await page.evaluate(id => {
    document.getElementById(id)?.remove();
  }, inputId);

  // The editor is created once Monaco loads, so it may not exist yet
  await locator.locator('textarea').waitFor({ state: 'attached' });

  // Focus monaco
  await locator.click();

  const browserName = locator.page().context().browser()?.browserType().name();
  if (browserName !== 'firefox') {
    // Chromium on mac and webkit on any OS don't seem to paste w/ the keyboard shortcut
    await locator.locator('textarea').evaluate(async (element, evalText) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', evalText);
      const clipboardEvent = new ClipboardEvent('paste', {
        clipboardData,
      });
      element.dispatchEvent(clipboardEvent);
    }, text);
  } else {
    await page.keyboard.press(`${modifier}+V`);
  }

  if (text.length > 0) {
    // Sanity check the paste happened
    await expect(locator.locator('textarea')).not.toBeEmpty();
  }
}

/**
 * Wait for loading status of iris grid to disappear
 * @param page
 */
export async function waitForLoadingDone(
  page: Page,
  tableNumber = 0
): Promise<void> {
  await expect(
    page
      .locator('.iris-grid')
      .nth(tableNumber)
      .locator('.iris-grid-loading-status')
  ).toHaveCount(0);
}

/**
 * Get the grid of an iris grid panel
 * @param page
 * @param index Index of the panel, in DOM order
 * @returns Locator for the grid
 */
export function getGrid(page: Page, index = 0): Locator {
  return page.locator('.iris-grid-panel .iris-grid').nth(index);
}

/**
 * Wait for the grid to report the expected total number of rows
 * @param grid Locator for the grid
 * @param rowCount Expected number of rows in the whole table, not just the viewport
 */
export async function expectGridRowCount(
  grid: Locator,
  rowCount: number
): Promise<void> {
  await expect
    .poll(async () => {
      const description = await getGridDescription(grid);
      return Number(/^Grid with (\d+) rows?/.exec(description)?.[1]);
    })
    .toBe(rowCount);
}

/**
 * Get the background colour painted behind each visible cell in a column
 * @param grid Locator for the grid
 * @param column Column to read, by visible index or header text
 * @returns The colours, keyed by visible row index
 */
export async function getColumnBackgroundColors(
  grid: Locator,
  column: ColumnRef
): Promise<Map<number, string>> {
  const rows = await getVisibleRows(grid);
  const colors = await Promise.all(
    rows.map(row => getCellBackgroundColor(grid, column, row))
  );
  return new Map(rows.map((row, i) => [row, colors[i]]));
}

/**
 * Wait for exactly the expected visible rows of a column to be painted
 * differently from a baseline, e.g. to check which rows are selected or
 * formatted without depending on the theme colours.
 * Move the mouse off the grid first so row hover is not picked up.
 * @param grid Locator for the grid
 * @param column Column to check, by visible index or header text
 * @param baseline Colours from `getColumnBackgroundColors` before the change
 * @param expectedRows Visible row indexes expected to differ from the baseline
 */
export async function expectHighlightedRows(
  grid: Locator,
  column: ColumnRef,
  baseline: Map<number, string>,
  expectedRows: number[]
): Promise<void> {
  await expect
    .poll(
      async () => {
        const colors = await getColumnBackgroundColors(grid, column);
        return [...colors]
          .filter(([row, color]) => color !== baseline.get(row))
          .map(([row]) => row);
      },
      {
        message: `Expected rows ${JSON.stringify(
          expectedRows
        )} of column "${column}" to be highlighted`,
      }
    )
    .toEqual(expectedRows);
}

/**
 * Waits for a specified amount of context menus to exist
 * @param page
 * @param count The amount of context menus
 */
export async function expectContextMenus(
  page: Page,
  count: number
): Promise<void> {
  await expect(page.locator('.context-menu-container')).toHaveCount(count);
  await expect(page.locator('.loading-spinner')).toHaveCount(0);
}

/**
 * Drags element to target and waits for drop indicator to show before releasing. Origin is the top-left of the page.
 *
 * Note: Can slow down drag by increasing the # of steps. Webkit is especially finicky if the drag happens too quick
 * Not too sure why but if this is no longer the case the steps param can be removed
 *
 * @param element Locator for element to be dragged
 * @param target Locator for element to drag to
 * @param targetIndicator Locator for droppable area that shows a dropping state
 * @param offsetY Vertical adjustment from destination element
 * @param steps Intermediate mouse move events on the way to destination
 */
export async function dragComponent(
  element: Locator,
  target: Locator,
  targetIndicator: Locator,
  offsetY = 0,
  steps = 100
): Promise<void> {
  const page = element.page();
  const destinationPos = await target.boundingBox();
  if (destinationPos === null) throw new Error('element not found');

  await expect(targetIndicator).toHaveCount(0);

  await element.hover();
  await page.mouse.down();
  await page.mouse.move(
    destinationPos.x + destinationPos.width / 2,
    destinationPos.y + destinationPos.height / 2 + offsetY,
    {
      steps,
    }
  );
  // repeated this mouse.move because of a comment in Playwright docs about manual drag
  // https://playwright.dev/docs/input#dragging-manually
  await page.mouse.move(
    destinationPos.x + destinationPos.width / 2,
    destinationPos.y + destinationPos.height / 2 + offsetY,
    {
      steps,
    }
  );

  await expect(targetIndicator).not.toHaveCount(0);
  await page.mouse.up();
  await expect(targetIndicator).toHaveCount(0);

  await waitForLoadingDone(page);
}

/**
 * Open the specified table option in the table sidebar
 * @param page Test page to execute on
 * @param tableOption Name of the table option to open.
 */
export async function openTableOption(
  page: Page,
  tableOption: string
): Promise<void> {
  await expect(page.getByText('Table Options')).toHaveCount(1);
  await page.getByText(tableOption).click();

  // Wait until the table option has fully appeared, by checking that the top level menu is no longer visible
  await expect(page.getByText('Table Options')).toHaveCount(0);
}

/**
 * Get the position of a column separator boundary in table headers
 * @param page Test page
 * @param columnIndex 0-based index of the column (separator is on the right edge)
 * @param depthFromRoot Depth of the header from the root (0 = top level header, opposite of headerGroup depth)
 * @returns x, y coordinates of the column separator center
 */
export async function getColumnSeparatorPosition(
  page: Page,
  columnIndex: number,
  depthFromRoot = 0
): Promise<{ x: number; y: number }> {
  const headerHeight = 30; // Based on default in IrisGridTheme
  const gridBox = await page.locator('.iris-grid .grid-wrapper').boundingBox();
  if (!gridBox) throw new Error('Grid not found');
  // Use the bounding box of the advanced filter menu element to determine the separator position
  // Each visible column has a hidden advanced filter menu element, even non-filterable columns
  // This is dependent on the implementation of advanced filter menu
  const advancedMenuBox = await page
    .locator('.advanced-filter-menu-container')
    .nth(columnIndex)
    .boundingBox();
  if (!advancedMenuBox) throw new Error('Advanced filter menu not found');

  return {
    x: advancedMenuBox.x + advancedMenuBox.width,
    // advancedMenuBox.y changes depending on filter bar state
    // Use the grid coordinate and the header height to calculate the offset
    y: gridBox.y + headerHeight * depthFromRoot + headerHeight / 2,
  };
}

/**
 * Drag a column separator to resize the column width
 * @param page Test page
 * @param columnIndex 0-based index of the column to resize
 * @param deltaX Number of pixels to move the separator (positive = wider, negative = narrower)
 * @param depthFromRoot Depth of the header from the root (0 = top level header, opposite of headerGroup depth)
 * @param steps Number of intermediate steps for the drag operation
 */
export async function dragColumnSeparator(
  page: Page,
  columnIndex: number,
  deltaX: number,
  depthFromRoot = 0,
  steps = 50
): Promise<void> {
  const separatorPos = await getColumnSeparatorPosition(
    page,
    columnIndex,
    depthFromRoot
  );

  // Move to separator position and start drag
  await page.mouse.move(separatorPos.x, separatorPos.y);
  await page.mouse.down();

  // Drag to new position
  await page.mouse.move(separatorPos.x + deltaX, separatorPos.y, { steps });

  // Release mouse
  await page.mouse.up();

  // Wait for any layout updates
  await page.waitForTimeout(100);
}

/**
 * Creating a visible element at the specified coordinates.
 * Useful for debugging tests that involve mouse movement.
 * @param page Test page
 * @param x X coordinate
 * @param y Y coordinate
 * @param size Size of the marker circle
 */
export async function markerAtCoordinates(
  page: Page,
  x: number,
  y: number,
  color = 'red',
  size = 4
): Promise<void> {
  await page.evaluate(
    ({ x, y, color, size }) => {
      const marker = document.createElement('div');
      Object.assign(marker.style, {
        position: 'fixed',
        top: `${y - size / 2}px`,
        left: `${x - size / 2}px`,
        pointerEvents: 'none',
        backgroundColor: color,
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
      });
      document.body.appendChild(marker);
    },
    { x, y, color, size }
  );
}

export default {
  gotoPage,
  generateVarName,
  openTable,
  openPlot,
  pasteInMonaco,
  typeInMonaco,
  waitForLoadingDone,
  expectContextMenus,
  dragComponent,
  openTableOption,
  getColumnSeparatorPosition,
  dragColumnSeparator,
};
