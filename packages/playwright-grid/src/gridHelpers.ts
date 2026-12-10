import { expect, type Locator } from '@playwright/test';
import type { GridA11yAttributes, GridA11yRect } from '@deephaven/grid';

/**
 * Attributes on the grid's accessibility snapshot.
 * Declared here rather than imported so this package does not pull the grid
 * runtime into the test process. The `satisfies` check fails to compile if the
 * grid ever renames one.
 */
const ATTRIBUTES = {
  describe: 'data-grid-a11y-describe',
  snapshot: 'data-grid-a11y-snapshot',
  column: 'data-grid-column',
  row: 'data-grid-row',
  header: 'data-grid-header',
  headerGroup: 'data-grid-header-group',
  depth: 'data-grid-depth',
  rect: 'data-grid-rect',
} as const satisfies GridA11yAttributes;

const CANVAS_SELECTOR = 'canvas.grid-canvas';

/**
 * How far into a cell to read its background. Backgrounds are filled from 1px
 * inside the cell, the selection outline reaches ~2px in, and text starts
 * after the cell padding.
 */
const BACKGROUND_SAMPLE_OFFSET = 3;

/** A column, either by visible index or by its column header text */
export type ColumnRef = number | string;

/** Click options passed through to Playwright, minus the position we compute */
export type GridClickOptions = Omit<
  NonNullable<Parameters<Locator['click']>[0]>,
  'position'
>;

/** The result of looking up a cell or column header in the grid */
type GridQueryResult = {
  /** The resolved visible column index, or null if the column could not be resolved */
  column: number | null;
  /** The bounds of the cell/header, or null if it is not in the viewport */
  rect: GridA11yRect | null;
  /** The text of the cell/header, or null if it is not in the viewport */
  text: string | null;
};

/**
 * Resolve the grid canvas from the provided locator.
 * Accepts either the canvas itself or any element containing it, so callers can
 * pass a panel/wrapper locator such as `.iris-grid`.
 * @param grid Locator for the grid canvas or an element containing it
 * @returns Locator for the grid canvas
 */
export async function resolveGridCanvas(grid: Locator): Promise<Locator> {
  const canvas = grid.locator(CANVAS_SELECTOR);
  return (await canvas.count()) > 0 ? canvas : grid;
}

/**
 * Escape a value for use in a CSS attribute selector.
 * @param value The value to escape
 * @returns The escaped value
 */
function escapeAttributeValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Parse the `x,y,width,height` of a rect attribute.
 * @param value The attribute value, or null if there was no attribute
 * @returns The rect, or null if there was nothing to parse
 */
function parseRect(value: string | null): GridA11yRect | null {
  if (value == null) {
    return null;
  }
  const [x, y, width, height] = value.split(',').map(Number);
  // Fail here rather than letting NaN reach a click position or assertion
  if (![x, y, width, height].every(Number.isFinite)) {
    throw new Error(`Invalid ${ATTRIBUTES.rect} "${value}".`);
  }
  return { x, y, width, height };
}

/**
 * Turn the grid's accessibility snapshot on and wait for it to render.
 * The snapshot is off by default, and once on the grid keeps it in sync with
 * the viewport, so this only clicks when the snapshot is not already showing.
 * @param canvas Locator for the grid canvas
 * @returns Locator for the rendered snapshot
 */
async function showSnapshot(canvas: Locator): Promise<Locator> {
  const describeButton = canvas.locator(`[${ATTRIBUTES.describe}]`);
  if ((await describeButton.count()) === 0) {
    throw new Error(
      'No Deephaven grid found. Ensure the locator resolves to a grid canvas.'
    );
  }

  const snapshot = canvas.locator(`[${ATTRIBUTES.snapshot}]`);
  // Check and click in one step, so concurrent helpers cannot toggle it back off.
  // The button is canvas fallback content, so it is never painted and cannot be clicked for real
  await describeButton.evaluate(button => {
    if (button.getAttribute('aria-pressed') !== 'true') {
      (button as HTMLButtonElement).click();
    }
  });
  await expect.poll(async () => snapshot.count()).toBeGreaterThan(0);

  return snapshot;
}

/**
 * Resolve a column reference to a visible column index.
 * @param snapshot Locator for the rendered snapshot
 * @param column Column to resolve, by visible index or header text
 * @returns The visible column index, or null if the header is not in the viewport
 */
async function resolveColumn(
  snapshot: Locator,
  column: ColumnRef
): Promise<number | null> {
  if (typeof column === 'number') {
    return column;
  }

  const header = snapshot.locator(
    `[${ATTRIBUTES.header}="${escapeAttributeValue(column)}"]`
  );
  if ((await header.count()) === 0) {
    return null;
  }
  const index = await header.first().getAttribute(ATTRIBUTES.column);
  return index == null ? null : Number(index);
}

/**
 * Build the error thrown when a query could not be resolved.
 * @param result The failed query result
 * @param column The requested column
 * @param description Description of what was being looked up
 * @returns The error to throw
 */
function makeQueryError(
  result: GridQueryResult,
  column: ColumnRef,
  description: string
): Error {
  if (result.column == null) {
    return new Error(
      `No column with header "${column}" is currently in the viewport.`
    );
  }
  return new Error(`${description} is not currently in the viewport.`);
}

/**
 * Look up the text and bounds of a cell.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column to look up, by visible index or header text
 * @param row Visible row index to look up
 * @returns The query result
 */
async function queryCell(
  grid: Locator,
  column: ColumnRef,
  row: number
): Promise<GridQueryResult> {
  const canvas = await resolveGridCanvas(grid);
  const snapshot = await showSnapshot(canvas);

  const columnIndex = await resolveColumn(snapshot, column);
  if (columnIndex == null) {
    return { column: null, rect: null, text: null };
  }

  const cell = snapshot.locator(
    `[${ATTRIBUTES.row}="${row}"][${ATTRIBUTES.column}="${columnIndex}"]`
  );
  if ((await cell.count()) === 0) {
    return { column: columnIndex, rect: null, text: null };
  }

  const [rect, text] = await Promise.all([
    cell.getAttribute(ATTRIBUTES.rect),
    cell.textContent(),
  ]);
  return { column: columnIndex, rect: parseRect(rect), text: text ?? '' };
}

/**
 * Look up the text and bounds of a column header.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column to look up, by visible index or header text
 * @returns The query result
 */
async function queryColumnHeader(
  grid: Locator,
  column: ColumnRef
): Promise<GridQueryResult> {
  const canvas = await resolveGridCanvas(grid);
  const snapshot = await showSnapshot(canvas);

  const columnIndex = await resolveColumn(snapshot, column);
  if (columnIndex == null) {
    return { column: null, rect: null, text: null };
  }

  const header = snapshot.locator(
    `[${ATTRIBUTES.header}][${ATTRIBUTES.column}="${columnIndex}"]`
  );
  if ((await header.count()) === 0) {
    return { column: columnIndex, rect: null, text: null };
  }

  const [rect, text] = await Promise.all([
    header.getAttribute(ATTRIBUTES.rect),
    header.getAttribute(ATTRIBUTES.header),
  ]);
  return { column: columnIndex, rect: parseRect(rect), text };
}

/**
 * Wait until the grid has rendered and its contents can be read.
 * @param grid Locator for the grid canvas or an element containing it
 */
export async function waitForGrid(grid: Locator): Promise<void> {
  const canvas = await resolveGridCanvas(grid);
  await expect
    .poll(async () => {
      const snapshot = await showSnapshot(canvas);
      return snapshot.locator(`[${ATTRIBUTES.row}]`).count();
    })
    .toBeGreaterThan(0);
}

/**
 * Get the grid's description of its size, selection, and viewport, e.g. for
 * asserting the selection.
 * @param grid Locator for the grid canvas or an element containing it
 * @returns The description, e.g. `Grid with 100 rows and 3 columns. 2 cells selected. Showing rows 1 to 20, columns x, y, z.`
 */
export async function getGridDescription(grid: Locator): Promise<string> {
  const canvas = await resolveGridCanvas(grid);
  const snapshot = await showSnapshot(canvas);
  const description = await snapshot
    .locator('[role="status"]')
    .first()
    .textContent();
  return description ?? '';
}

/**
 * Get the text of every column header currently in the viewport, in visible order.
 * Only includes bottom level headers, not the groups above them.
 * @param grid Locator for the grid canvas or an element containing it
 * @returns The visible column header names
 */
export async function getColumnHeaderNames(grid: Locator): Promise<string[]> {
  const canvas = await resolveGridCanvas(grid);
  const snapshot = await showSnapshot(canvas);
  const headers = await snapshot
    .locator(`[${ATTRIBUTES.header}]`)
    .evaluateAll(
      (elements, attribute) =>
        elements.map(element => element.getAttribute(attribute) ?? ''),
      ATTRIBUTES.header
    );
  return headers;
}

/** Options for looking up a column header group */
export type ColumnHeaderGroupOptions = {
  /** Depth of the group, 1 for the row directly above the bottom level headers. Matches any depth when omitted */
  depth?: number;
};

/**
 * Build the selector for column header groups.
 * @param name Text of the group, or undefined to match any group
 * @param depth Depth of the group, or undefined to match any depth
 * @returns The selector
 */
function getColumnHeaderGroupSelector(
  name: string | undefined,
  depth: number | undefined
): string {
  const nameSelector =
    name == null
      ? `[${ATTRIBUTES.headerGroup}]`
      : `[${ATTRIBUTES.headerGroup}="${escapeAttributeValue(name)}"]`;
  const depthSelector = depth == null ? '' : `[${ATTRIBUTES.depth}="${depth}"]`;
  return `${nameSelector}${depthSelector}`;
}

/**
 * Get the text of every column header group currently in the viewport, top to
 * bottom then left to right.
 * @param grid Locator for the grid canvas or an element containing it
 * @param options Lookup options, e.g. `{ depth: 1 }` for a single row of groups
 * @returns The visible column header group names
 */
export async function getColumnHeaderGroupNames(
  grid: Locator,
  { depth }: ColumnHeaderGroupOptions = {}
): Promise<string[]> {
  const canvas = await resolveGridCanvas(grid);
  const snapshot = await showSnapshot(canvas);
  return snapshot
    .locator(getColumnHeaderGroupSelector(undefined, depth))
    .evaluateAll(
      (elements, attribute) =>
        elements.map(element => element.getAttribute(attribute) ?? ''),
      ATTRIBUTES.headerGroup
    );
}

/**
 * Get the bounds of a column header group, relative to the top left of the grid canvas.
 * Groups split by the frozen columns appear twice, in which case this is the leftmost part.
 * @param grid Locator for the grid canvas or an element containing it
 * @param name Text of the group
 * @param options Lookup options, e.g. `{ depth: 1 }` to tell apart groups with the same name
 * @returns The bounds of the group
 */
export async function getColumnHeaderGroupRect(
  grid: Locator,
  name: string,
  { depth }: ColumnHeaderGroupOptions = {}
): Promise<GridA11yRect> {
  const canvas = await resolveGridCanvas(grid);
  const snapshot = await showSnapshot(canvas);
  const group = snapshot.locator(getColumnHeaderGroupSelector(name, depth));
  const rect =
    (await group.count()) > 0
      ? parseRect(await group.first().getAttribute(ATTRIBUTES.rect))
      : null;
  if (rect == null) {
    throw new Error(
      `No column header group "${name}"${
        depth == null ? '' : ` at depth ${depth}`
      } is currently in the viewport.`
    );
  }
  return rect;
}

/**
 * Click the centre of a column header group.
 * @param grid Locator for the grid canvas or an element containing it
 * @param name Text of the group
 * @param options Lookup and Playwright click options
 */
export async function clickColumnHeaderGroup(
  grid: Locator,
  name: string,
  { depth, ...options }: ColumnHeaderGroupOptions & GridClickOptions = {}
): Promise<void> {
  const canvas = await resolveGridCanvas(grid);
  const rect = await getColumnHeaderGroupRect(canvas, name, { depth });
  await canvas.click({
    ...options,
    position: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
  });
}

/**
 * Get the visible row indexes currently in the viewport.
 * @param grid Locator for the grid canvas or an element containing it
 * @returns The visible row indexes, in visible order
 */
export async function getVisibleRows(grid: Locator): Promise<number[]> {
  const canvas = await resolveGridCanvas(grid);
  const snapshot = await showSnapshot(canvas);
  const rows = await snapshot
    .locator(`tbody tr [${ATTRIBUTES.row}]:first-child`)
    .evaluateAll(
      (elements, attribute) =>
        elements.map(element => Number(element.getAttribute(attribute))),
      ATTRIBUTES.row
    );
  return rows;
}

/**
 * Get the text of every cell in a column currently in the viewport, top to bottom.
 * Returns an empty array when the column is not in the viewport, so it can be
 * polled while data loads.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column to read, by visible index or header text
 * @returns The cell texts, in visible order
 */
export async function getColumnCellTexts(
  grid: Locator,
  column: ColumnRef
): Promise<string[]> {
  const canvas = await resolveGridCanvas(grid);
  const snapshot = await showSnapshot(canvas);
  const columnIndex = await resolveColumn(snapshot, column);
  if (columnIndex == null) {
    return [];
  }
  return snapshot
    .locator(`tbody [${ATTRIBUTES.row}][${ATTRIBUTES.column}="${columnIndex}"]`)
    .evaluateAll(elements =>
      elements.map(element => element.textContent ?? '')
    );
}

/**
 * Get the colour painted at a point on the grid canvas, e.g. to check a hover
 * or selection highlight that the accessibility snapshot does not describe.
 * @param grid Locator for the grid canvas or an element containing it
 * @param x Distance from the left of the canvas, in CSS pixels
 * @param y Distance from the top of the canvas, in CSS pixels
 * @returns The colour as `#rrggbb`, or `#rrggbbaa` if it is not opaque
 */
export async function getCanvasColor(
  grid: Locator,
  x: number,
  y: number
): Promise<string> {
  const canvas = await resolveGridCanvas(grid);
  return canvas.evaluate(
    (element, point) => {
      const canvasElement = element as HTMLCanvasElement;
      const context = canvasElement.getContext('2d');
      if (context == null) {
        throw new Error('Grid canvas has no 2d context.');
      }
      // The backing store is scaled by the device pixel ratio. Use the layout
      // size, as the point is in layout pixels and a CSS transform on the grid
      // would also scale the bounding client rect
      const scaleX = canvasElement.width / canvasElement.clientWidth;
      const scaleY = canvasElement.height / canvasElement.clientHeight;
      const [r, g, b, a] = context.getImageData(
        Math.floor(point.x * scaleX),
        Math.floor(point.y * scaleY),
        1,
        1
      ).data;
      const toHex = (value: number) => value.toString(16).padStart(2, '0');
      return `#${toHex(r)}${toHex(g)}${toHex(b)}${a === 255 ? '' : toHex(a)}`;
    },
    { x, y }
  );
}

/**
 * Get the background colour painted in a cell, read from the canvas pixels.
 * Samples a point inside the cell's left padding, clear of the text and the
 * selection outline, so it reflects the row stripe, row hover, selection, and
 * any formatting painted behind the text. Move the mouse off the grid first if
 * the row hover colour should not be included.
 * The cell's left edge must be in view, as a cell scrolled partly under the
 * left edge has no padding left on screen and may be sampled on its text.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column of the cell, by visible index or header text
 * @param row Visible row index of the cell
 * @returns The colour as `#rrggbb`, or `#rrggbbaa` if it is not opaque
 */
export async function getCellBackgroundColor(
  grid: Locator,
  column: ColumnRef,
  row: number
): Promise<string> {
  const canvas = await resolveGridCanvas(grid);
  const rect = await getCellRect(canvas, column, row);
  return sampleCellBackground(canvas, column, row, rect);
}

/**
 * Read the background colour of a cell from the canvas at its bounds.
 * @param canvas Locator for the grid canvas
 * @param column Column of the cell, for the error message
 * @param row Visible row index of the cell, for the error message
 * @param rect Bounds of the cell, relative to the top left of the canvas
 * @returns The colour as `#rrggbb`, or `#rrggbbaa` if it is not opaque
 */
async function sampleCellBackground(
  canvas: Locator,
  column: ColumnRef,
  row: number,
  rect: GridA11yRect
): Promise<string> {
  // The rect is clipped to what is on screen, so a sliver of a cell would put
  // the sample point outside of it
  if (rect.width <= BACKGROUND_SAMPLE_OFFSET * 2) {
    throw new Error(
      `Cell (${column}, ${row}) is only ${rect.width}px wide on screen, too narrow to read its background. Scroll it into view first.`
    );
  }
  return getCanvasColor(
    canvas,
    rect.x + BACKGROUND_SAMPLE_OFFSET,
    rect.y + rect.height / 2
  );
}

/**
 * Get the background colour painted in every cell of a column currently in the
 * viewport, read from the canvas pixels. See `getCellBackgroundColor` for what
 * the colour includes.
 * The rows and their bounds come from a single read of the snapshot, so a
 * viewport change while reading, e.g. the grid resizing, cannot leave a row
 * that is no longer in the snapshot to be looked up. Returns an empty map when
 * the column is not in the viewport, so it can be polled while data loads.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column to read, by visible index or header text
 * @returns The colours by visible row index, in visible order
 */
export async function getColumnCellBackgroundColors(
  grid: Locator,
  column: ColumnRef
): Promise<Map<number, string>> {
  const canvas = await resolveGridCanvas(grid);
  const snapshot = await showSnapshot(canvas);
  const columnIndex = await resolveColumn(snapshot, column);
  if (columnIndex == null) {
    return new Map();
  }
  const cells = await snapshot
    .locator(`tbody [${ATTRIBUTES.row}][${ATTRIBUTES.column}="${columnIndex}"]`)
    .evaluateAll(
      (elements, attributes) =>
        elements.map(element => ({
          row: Number(element.getAttribute(attributes.row)),
          rect: element.getAttribute(attributes.rect),
        })),
      { row: ATTRIBUTES.row, rect: ATTRIBUTES.rect }
    );
  const colors = await Promise.all(
    cells.map(async ({ row, rect }) => {
      const parsedRect = parseRect(rect);
      if (parsedRect == null) {
        throw new Error(`Cell (${column}, ${row}) has no ${ATTRIBUTES.rect}.`);
      }
      return sampleCellBackground(canvas, column, row, parsedRect);
    })
  );
  return new Map(cells.map(({ row }, i) => [row, colors[i]]));
}

/**
 * Get the text rendered in a cell.
 * Returns null when the grid has not rendered or the cell is not in the
 * viewport, so it can be polled while data loads.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column of the cell, by visible index or header text
 * @param row Visible row index of the cell
 * @returns The cell text, or null if it is not available
 */
export async function getCellText(
  grid: Locator,
  column: ColumnRef,
  row: number
): Promise<string | null> {
  const { text } = await queryCell(grid, column, row);
  return text;
}

/**
 * Get the bounds of a cell, relative to the top left of the grid canvas.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column of the cell, by visible index or header text
 * @param row Visible row index of the cell
 * @returns The bounds of the cell
 */
export async function getCellRect(
  grid: Locator,
  column: ColumnRef,
  row: number
): Promise<GridA11yRect> {
  const result = await queryCell(grid, column, row);
  if (result.rect == null) {
    throw makeQueryError(result, column, `Cell (${column}, ${row})`);
  }
  return result.rect;
}

/**
 * Get the centre of a cell in page coordinates, e.g. for `page.mouse` actions.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column of the cell, by visible index or header text
 * @param row Visible row index of the cell
 * @returns The page coordinates of the centre of the cell
 */
export async function getCellLocation(
  grid: Locator,
  column: ColumnRef,
  row: number
): Promise<{ x: number; y: number }> {
  const canvas = await resolveGridCanvas(grid);
  const rect = await getCellRect(canvas, column, row);
  const box = await canvas.boundingBox();
  if (box == null) {
    throw new Error('Grid canvas is not visible.');
  }
  return {
    x: box.x + rect.x + rect.width / 2,
    y: box.y + rect.y + rect.height / 2,
  };
}

/**
 * Click the centre of a cell.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column of the cell, by visible index or header text
 * @param row Visible row index of the cell
 * @param options Playwright click options, e.g. `{ modifiers: ['Shift'] }`
 */
export async function clickCell(
  grid: Locator,
  column: ColumnRef,
  row: number,
  options?: GridClickOptions
): Promise<void> {
  const canvas = await resolveGridCanvas(grid);
  const rect = await getCellRect(canvas, column, row);
  await canvas.click({
    ...options,
    position: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
  });
}

/**
 * Get the text of a column header.
 * Returns null when the grid has not rendered or the column is not in the
 * viewport, so it can be polled while data loads.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column to look up, by visible index or header text
 * @returns The column header text, or null if it is not available
 */
export async function getColumnHeaderText(
  grid: Locator,
  column: ColumnRef
): Promise<string | null> {
  const { text } = await queryColumnHeader(grid, column);
  return text;
}

/**
 * Click the centre of a column header.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column to click, by visible index or header text
 * @param options Playwright click options, e.g. `{ modifiers: ['Shift'] }` to add a sort
 */
export async function clickColumnHeader(
  grid: Locator,
  column: ColumnRef,
  options?: GridClickOptions
): Promise<void> {
  const canvas = await resolveGridCanvas(grid);
  const result = await queryColumnHeader(canvas, column);
  if (result.rect == null) {
    throw makeQueryError(result, column, `Column header "${column}"`);
  }
  const { rect } = result;
  await canvas.click({
    ...options,
    position: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
  });
}

/**
 * Assert the text rendered in a cell, retrying until it matches or times out.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column of the cell, by visible index or header text
 * @param row Visible row index of the cell
 * @param expected The expected cell text
 */
export async function expectCellText(
  grid: Locator,
  column: ColumnRef,
  row: number,
  expected: string
): Promise<void> {
  const canvas = await resolveGridCanvas(grid);
  await expect
    .poll(() => getCellText(canvas, column, row), {
      message: `Expected cell (${column}, ${row}) to be "${expected}"`,
    })
    .toBe(expected);
}

/**
 * Assert the text of the first cells in a column, retrying until they match or time out.
 * Only the first `expected.length` visible cells are compared, so the assertion
 * does not depend on how many rows fit in the viewport.
 * @param grid Locator for the grid canvas or an element containing it
 * @param column Column to read, by visible index or header text
 * @param expected The expected cell texts, starting at the top of the viewport
 */
export async function expectColumnCellTexts(
  grid: Locator,
  column: ColumnRef,
  expected: string[]
): Promise<void> {
  const canvas = await resolveGridCanvas(grid);
  await expect
    .poll(
      async () =>
        (await getColumnCellTexts(canvas, column)).slice(0, expected.length),
      {
        message: `Expected column "${column}" to start with ${JSON.stringify(
          expected
        )}`,
      }
    )
    .toEqual(expected);
}

/**
 * Assert the visible column headers, retrying until they match or time out.
 * @param grid Locator for the grid canvas or an element containing it
 * @param expected The expected column header names, in visible order
 */
export async function expectColumnHeaderNames(
  grid: Locator,
  expected: string[]
): Promise<void> {
  const canvas = await resolveGridCanvas(grid);
  await expect
    .poll(() => getColumnHeaderNames(canvas), {
      message: `Expected column headers to be ${JSON.stringify(expected)}`,
    })
    .toEqual(expected);
}
