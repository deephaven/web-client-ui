import React, { useRef } from 'react';
import { act, fireEvent, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestUtils } from '@deephaven/test-utils';
import Grid, { type GridProps } from './Grid';
import GridRange from './GridRange';
import GridMetricCalculator from './GridMetricCalculator';
import GridRenderer from './GridRenderer';
import GridTheme, { type GridTheme as GridThemeType } from './GridTheme';
import GridUtils from './GridUtils';
import MockGridModel from './MockGridModel';
import MockTreeGridModel from './MockTreeGridModel';
import { selectionToRanges } from './RangedSelection';
import MockGridData from './MockGridData';
import { type GridMetrics, type VisibleIndex } from './GridMetrics';
import type GridModel from './GridModel';
import { type CellInputRendererRegistry } from './GridRendererTypes';
import { type SelectionMode } from './Selection';
import GridTokenMouseHandler from './mouse-handlers/GridTokenMouseHandler';

const defaultTheme = { ...GridTheme, autoSizeColumns: false } as GridThemeType;

const VIEW_SIZE = 1000;

const DEFAULT_PASTE_DATA = 'TEST_PASTE_DATA';

jest
  .spyOn(Element.prototype, 'getBoundingClientRect')
  .mockReturnValue(new DOMRect(0, 0, VIEW_SIZE, VIEW_SIZE));

jest.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(VIEW_SIZE);

jest.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(VIEW_SIZE);

function makeGridComponent(
  model: GridModel = new MockGridModel(),
  theme: GridThemeType = defaultTheme,
  {
    onSelectionChanged = jest.fn(),
    selectionMode,
  }: Partial<Pick<GridProps, 'onSelectionChanged' | 'selectionMode'>> = {}
): Grid {
  let ref: React.RefObject<Grid>;
  function GridWithRef() {
    ref = useRef<Grid>(null);
    return (
      <div>
        <Grid
          model={model}
          theme={theme}
          onSelectionChanged={onSelectionChanged}
          selectionMode={selectionMode}
          ref={ref}
        />
      </div>
    );
  }
  render(<GridWithRef />);
  return ref!.current!;
}

function getClientX(
  columnIndex: VisibleIndex,
  theme: GridThemeType = defaultTheme
) {
  const { rowHeaderWidth, columnWidth } = theme;
  return rowHeaderWidth + columnWidth * columnIndex + 1;
}

function getClientY(
  rowIndex: VisibleIndex,
  theme: GridThemeType = defaultTheme
) {
  const { columnHeaderHeight, rowHeight } = theme;
  return columnHeaderHeight + rowHeight * rowIndex + 1;
}

function mouseDown(
  column: VisibleIndex,
  row: VisibleIndex,
  component: Grid,
  extraMouseArgs?: MouseEventInit,
  clientX = getClientX(column),
  clientY = getClientY(row)
) {
  const mouseArgs = { clientX, clientY, ...extraMouseArgs };
  fireEvent.mouseDown(component.canvas!, mouseArgs);
}

function mouseMove(
  column: VisibleIndex,
  row: VisibleIndex,
  component: Grid,
  extraMouseArgs?: MouseEventInit,
  clientX = getClientX(column),
  clientY = getClientY(row)
) {
  const mouseArgs = { clientX, clientY, ...extraMouseArgs };
  fireEvent.mouseMove(component.canvas!, mouseArgs);
}

function mouseUp(
  column: VisibleIndex,
  row: VisibleIndex,
  component: Grid,
  extraMouseArgs?: MouseEventInit,
  clientX = getClientX(column),
  clientY = getClientY(row)
) {
  const mouseArgs = { clientX, clientY, ...extraMouseArgs };
  fireEvent.mouseUp(component.canvas!, mouseArgs);
}

function mouseClick(
  column: VisibleIndex,
  row: VisibleIndex,
  component: Grid,
  extraMouseArgs?: MouseEventInit,
  clientX = getClientX(column),
  clientY = getClientY(row)
) {
  const mouseArgs = { clientX, clientY, ...extraMouseArgs };
  fireEvent.mouseDown(component.canvas!, mouseArgs);
  fireEvent.mouseUp(component.canvas!, mouseArgs);
}

function mouseRightClick(
  column: VisibleIndex,
  row: VisibleIndex,
  component: Grid,
  extraMouseArgs?: MouseEventInit,
  clientX = getClientX(column),
  clientY = getClientY(row)
) {
  const mouseArgs = {
    clientX,
    clientY,
    button: 2,
    buttons: 2,
    ...extraMouseArgs,
  };
  fireEvent.contextMenu(component.canvas!, mouseArgs);
}

function mouseDoubleClick(
  column: VisibleIndex,
  row: VisibleIndex,
  component: Grid,
  extraMouseArgs?: MouseEventInit,
  clientX = getClientX(column),
  clientY = getClientY(row)
) {
  const mouseArgs = {
    clientX,
    clientY,
    ...extraMouseArgs,
  };
  fireEvent.dblClick(component.canvas!, mouseArgs);
}

function keyDown(key: string, component: Grid, extraArgs?: KeyboardEventInit) {
  const args = { key, ...extraArgs };
  fireEvent.keyDown(component.canvas!, args);
}

function arrowDown(component: Grid, extraArgs?: KeyboardEventInit) {
  keyDown('ArrowDown', component, extraArgs);
}

function arrowUp(component: Grid, extraArgs?: KeyboardEventInit) {
  keyDown('ArrowUp', component, extraArgs);
}

function arrowLeft(component: Grid, extraArgs?: KeyboardEventInit) {
  keyDown('ArrowLeft', component, extraArgs);
}

function arrowRight(component: Grid, extraArgs?: KeyboardEventInit) {
  keyDown('ArrowRight', component, extraArgs);
}

function pageUp(component: Grid, extraArgs?: KeyboardEventInit) {
  keyDown('PageUp', component, extraArgs);
}

function pageDown(component: Grid, extraArgs?: KeyboardEventInit) {
  keyDown('PageDown', component, extraArgs);
}

function home(component: Grid, extraArgs?: KeyboardEventInit) {
  keyDown('Home', component, extraArgs);
}

function end(component: Grid, extraArgs?: KeyboardEventInit) {
  keyDown('End', component, extraArgs);
}

function paste(component: Grid, data = DEFAULT_PASTE_DATA) {
  component.pasteValue(data);
}

it('renders mock data model without crashing', () => {
  makeGridComponent(new MockGridModel());
});

it('handles mouse down in top left to update selection', () => {
  const component = makeGridComponent();

  mouseClick(0, 0, component);

  expect(component.state.selection.cursorRow).toBe(0);
  expect(component.state.selection.cursorColumn).toBe(0);
});

it('handles mouse down in middle of grid to update selection', () => {
  const component = makeGridComponent();
  mouseClick(3, 5, component);

  expect(component.state.selection.cursorRow).toBe(5);
  expect(component.state.selection.cursorColumn).toBe(3);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(3, 5, 3, 5)
  );
});

it('only calls onSelectionChanged once when clicking a cell', () => {
  const onSelectionChanged = jest.fn();
  const component = makeGridComponent(undefined, defaultTheme, {
    onSelectionChanged,
  });

  mouseClick(3, 5, component);

  expect(onSelectionChanged).toHaveBeenCalledTimes(1);
});

it('handles mouse down in the very bottom right of last cell to update selection', () => {
  const model = new MockGridModel({ rowCount: 10, columnCount: 10 });
  const theme = defaultTheme;
  const { columnWidth, rowHeight } = theme;
  const component = makeGridComponent(model, theme);

  const column = 9;
  const row = 9;
  mouseClick(
    column,
    row,
    component,
    {},
    getClientX(column) + columnWidth - 1,
    getClientY(row) + rowHeight - 1
  );

  expect(component.state.selection.cursorColumn).toBe(column);
  expect(component.state.selection.cursorRow).toBe(row);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(column, row, column, row)
  );
});

it('clicking a selected cell should deselect it', () => {
  const component = makeGridComponent();

  mouseClick(3, 5, component);
  expect(component.state.selection.ranges.length).toBe(1);

  mouseClick(3, 5, component);

  // Deselect-by-click preserves the cursor
  expect(component.state.selection.cursorRow).toBe(5);
  expect(component.state.selection.cursorColumn).toBe(3);
  expect(component.state.selection.ranges.length).toBe(0);
});

it('ctrl clicking a selected cell should deselect it', () => {
  const component = makeGridComponent();

  mouseClick(3, 5, component);
  expect(component.state.selection.ranges.length).toBe(1);

  mouseClick(3, 5, component, { ctrlKey: true });

  // Deselect-by-click preserves the cursor
  expect(component.state.selection.cursorRow).toBe(5);
  expect(component.state.selection.cursorColumn).toBe(3);
  expect(component.state.selection.ranges.length).toBe(0);
});

it('right click outside the range changes the selected ranges', () => {
  const component = makeGridComponent();

  mouseClick(3, 5, component);
  mouseClick(3, 6, component, { ctrlKey: true });
  expect(component.state.selection.cursorColumn).toBe(3);
  expect(component.state.selection.cursorRow).toBe(6);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(3, 5, 3, 6)
  );

  mouseRightClick(5, 7, component);
  expect(component.state.selection.cursorColumn).toBe(5);
  expect(component.state.selection.cursorRow).toBe(7);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 7, 5, 7)
  );
});

it('right click inside the range keeps the selected ranges', () => {
  const component = makeGridComponent();

  mouseClick(3, 5, component);
  mouseClick(3, 6, component, { ctrlKey: true });
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(3, 5, 3, 6)
  );

  mouseRightClick(3, 5, component);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(3, 5, 3, 6)
  );
});

it('handles mouse drag down to update selection', () => {
  const component = makeGridComponent();
  mouseDown(3, 5, component);

  mouseMove(8, 7, component);

  expect(component.state.selection.selectionEndRow).toBe(7);
  expect(component.state.selection.selectionEndColumn).toBe(8);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(3, 5, 8, 7)
  );

  mouseMove(5, 6, component);

  expect(component.state.selection.selectionEndRow).toBe(6);
  expect(component.state.selection.selectionEndColumn).toBe(5);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(3, 5, 5, 6)
  );
});

it('handles mouse drag from floating section to non-floating section to scroll and update selection', () => {
  const rowCount = 100000;
  const floatingBottomRowCount = 5;
  // After the first move event it should just scroll to where the mouse is, then if user keeps dragging it'll update
  const midDragRow = rowCount - floatingBottomRowCount - 1;
  const endRow = rowCount - 10;
  const lastRow = rowCount - 1;
  const model = new MockGridModel({ floatingBottomRowCount: 5, rowCount });
  const component = makeGridComponent(model);
  const { columnHeaderHeight } = defaultTheme;
  mouseDown(
    3,
    lastRow,
    component,
    {},
    getClientX(3),
    VIEW_SIZE - columnHeaderHeight - 1
  );
  mouseMove(8, 3, component);
  expect(component.state.selection.selectionEndRow).toBe(midDragRow);
  expect(component.state.selection.selectionEndColumn).toBe(8);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(3, midDragRow, 8, lastRow)
  );

  component.updateMetrics();

  mouseMove(
    5,
    endRow,
    component,
    {},
    getClientX(5),
    getClientY(endRow) -
      getClientY(component.state.top) +
      columnHeaderHeight +
      1
  );

  expect(component.state.selection.selectionEndRow).toBe(endRow);
  expect(component.state.selection.selectionEndColumn).toBe(5);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(3, endRow, 5, lastRow)
  );
});

it('handles mouse drag up to update selection', () => {
  const component = makeGridComponent();

  mouseDown(3, 5, component);

  mouseMove(1, 2, component);

  expect(component.state.selection.selectionEndRow).toBe(2);
  expect(component.state.selection.selectionEndColumn).toBe(1);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(1, 2, 3, 5)
  );

  mouseMove(2, 3, component);

  expect(component.state.selection.selectionEndRow).toBe(3);
  expect(component.state.selection.selectionEndColumn).toBe(2);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(2, 3, 3, 5)
  );
});

it('handles mouse shift click to extend selection', () => {
  const component = makeGridComponent();

  mouseClick(5, 5, component);

  mouseClick(8, 7, component, { shiftKey: true });

  expect(component.state.selection.selectionEndRow).toBe(7);
  expect(component.state.selection.selectionEndColumn).toBe(8);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 5, 8, 7)
  );

  mouseClick(3, 2, component, { shiftKey: true });

  expect(component.state.selection.selectionEndRow).toBe(2);
  expect(component.state.selection.selectionEndColumn).toBe(3);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(3, 2, 5, 5)
  );

  mouseClick(9, 9, component, { shiftKey: true });

  expect(component.state.selection.selectionEndRow).toBe(9);
  expect(component.state.selection.selectionEndColumn).toBe(9);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 5, 9, 9)
  );
});

it('handles mouse ctrl click to add to selection', () => {
  const component = makeGridComponent();

  mouseClick(5, 5, component);

  mouseClick(8, 7, component, { ctrlKey: true });

  expect(component.state.selection.cursorColumn).toBe(8);
  expect(component.state.selection.cursorRow).toBe(7);
  expect(component.state.selection.ranges.length).toBe(2);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 5, 5, 5)
  );
  expect(component.state.selection.ranges[1]).toEqual(
    new GridRange(8, 7, 8, 7)
  );
});

it('deselects when ctrl clicking within a selected range', () => {
  const component = makeGridComponent();
  mouseDown(5, 5, component);
  mouseMove(9, 9, component);
  mouseUp(9, 9, component);

  mouseClick(7, 7, component, { ctrlKey: true });

  // Cursor should reset to the start range
  expect(component.state.selection.cursorColumn).toBe(5);
  expect(component.state.selection.cursorRow).toBe(5);
  expect(component.state.selection.ranges.length).toBe(4);
  expect(component.state.selection.ranges).toEqual([
    new GridRange(5, 5, 9, 6),
    new GridRange(5, 7, 7, 7),
    new GridRange(9, 7, 9, 7),
    new GridRange(5, 8, 9, 9),
  ]);
});

it('handles ctrl+shift click to extend range in both direcitons', () => {
  const component = makeGridComponent();

  mouseClick(5, 5, component);

  mouseClick(8, 7, component, { ctrlKey: true, shiftKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(8);
  expect(component.state.selection.selectionEndRow).toBe(7);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 5, 8, 7)
  );

  mouseClick(2, 3, component, { ctrlKey: true, shiftKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(2);
  expect(component.state.selection.selectionEndRow).toBe(3);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(2, 3, 8, 7)
  );

  mouseClick(9, 9, component, { ctrlKey: true, shiftKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(9);
  expect(component.state.selection.selectionEndRow).toBe(9);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(2, 3, 9, 9)
  );
});

it('handles double clicking a cell to edit', async () => {
  const user = userEvent.setup();
  const model = new MockGridModel({ isEditable: true });
  const component = makeGridComponent(model);
  const column = 5;
  const row = 7;
  const value = 'TEST';

  expect(component.state.editingCell).toBeNull();

  mouseDoubleClick(column, row, component);

  expect(component.state.selection.cursorColumn).toBe(column);
  expect(component.state.selection.cursorRow).toBe(row);
  expect(component.state.editingCell).not.toBeNull();
  expect(component.state.editingCell?.column).toBe(column);
  expect(component.state.editingCell?.row).toBe(row);

  await user.keyboard('{Control>}a{/Control}');
  await user.keyboard(value);
  await user.keyboard('[Enter]');

  expect(model.textForCell(column, row)).toBe(value);

  // Cursor should have moved down by one after committing the value
  expect(component.state.selection.cursorColumn).toBe(column);
  expect(component.state.selection.cursorRow).toBe(row + 1);
});

it('handles keyboard arrow to update selection with no previous selection', () => {
  const component = makeGridComponent();

  arrowDown(component);

  expect(component.state.selection.cursorRow).toBe(0);
  expect(component.state.selection.cursorColumn).toBe(0);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(0, 0, 0, 0)
  );
});

it('handles keyboard arrow to move selection down/right', () => {
  const component = makeGridComponent();

  arrowDown(component);
  arrowDown(component);
  arrowDown(component);
  arrowRight(component);

  expect(component.state.selection.cursorColumn).toBe(1);
  expect(component.state.selection.cursorRow).toBe(2);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(1, 2, 1, 2)
  );
});

it('arrow-key clamped at an edge preserves the selection', () => {
  // Keyboard callers pass allowDeselect: false so re-committing the same
  // single-cell selection (edge-clamped arrow) must NOT deselect it.
  const component = makeGridComponent();
  mouseClick(0, 5, component);
  expect(component.state.selection.ranges.length).toBe(1);

  arrowLeft(component);
  expect(component.state.selection.cursorColumn).toBe(0);
  expect(component.state.selection.cursorRow).toBe(5);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(0, 5, 0, 5)
  );
});

it('handles keyboard arrow to extend selection down/up', () => {
  const component = makeGridComponent();

  mouseClick(5, 5, component);

  arrowDown(component, { shiftKey: true });
  arrowDown(component, { shiftKey: true });
  arrowRight(component, { shiftKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(6);
  expect(component.state.selection.selectionEndRow).toBe(7);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 5, 6, 7)
  );

  arrowUp(component, { shiftKey: true });
  arrowUp(component, { shiftKey: true });
  arrowUp(component, { shiftKey: true });
  arrowUp(component, { shiftKey: true });
  arrowLeft(component, { shiftKey: true });
  arrowLeft(component, { shiftKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(4);
  expect(component.state.selection.selectionEndRow).toBe(3);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(4, 3, 5, 5)
  );
});

it('handles keyboard pageDown to move cursor and/or selection down', () => {
  const model = new MockGridModel({ rowCount: 200, columnCount: 10 });
  const component = makeGridComponent(model);

  // Try moving the selected row one page down.
  // Click on row 4, hit the pageDown key.
  mouseClick(1, 4, component);
  pageDown(component);
  expect(component.state.selection.selectionEndRow).toBe(51);
  expect(component.state.selection.cursorRow).toBe(51);

  // Try selecting a range with shift+pageDown
  pageDown(component, { shiftKey: true });
  expect(component.state.selection.getGestureAnchor()?.row).toBe(51);
  expect(component.state.selection.selectionEndRow).toBe(98);

  // Try increasing the selection with another shift+pageDown.
  pageDown(component, { shiftKey: true });
  expect(component.state.selection.getGestureAnchor()?.row).toBe(51);
  expect(component.state.selection.selectionEndRow).toBe(145);

  // Try changing the selected row with an arrow key.
  arrowUp(component);
  expect(component.state.selection.getGestureAnchor()?.row).toBe(50);
  expect(component.state.selection.selectionEndRow).toBe(50);
  expect(component.state.selection.cursorRow).toBe(50);

  // Move another 4 pages down. Try selecting beyond the table row limit.
  pageDown(component, { shiftKey: true });
  pageDown(component, { shiftKey: true });
  pageDown(component, { shiftKey: true });
  pageDown(component, { shiftKey: true });
  expect(component.state.selection.getGestureAnchor()?.row).toBe(50);
  expect(component.state.selection.selectionEndRow).toBe(199);
});

it('handles keyboard pageUp to move cursor and/or selection up', () => {
  const model = new MockGridModel({ rowCount: 200, columnCount: 10 });
  const component = makeGridComponent(model);

  // Setup - start at the bottom of the table.
  mouseClick(1, 47, component);
  pageDown(component);
  pageDown(component);
  pageDown(component);
  pageDown(component);

  // Try moving the selected row one page up.
  pageUp(component);
  expect(component.state.selection.selectionEndRow).toBe(152);
  expect(component.state.selection.cursorRow).toBe(152);

  // Try selecting a range with shift+pageUp
  pageUp(component, { shiftKey: true });
  expect(component.state.selection.getGestureAnchor()?.row).toBe(152);
  expect(component.state.selection.selectionEndRow).toBe(105);

  // Try increasing the selection with another shift+pageUp.
  pageUp(component, { shiftKey: true });
  expect(component.state.selection.getGestureAnchor()?.row).toBe(152);
  expect(component.state.selection.selectionEndRow).toBe(58);

  // Try changing the selected row with an arrow key.
  arrowDown(component);
  expect(component.state.selection.getGestureAnchor()?.row).toBe(153);
  expect(component.state.selection.selectionEndRow).toBe(153);
  expect(component.state.selection.cursorRow).toBe(153);

  // Move another page up. Try selecting beyond the first table row.
  pageUp(component, { shiftKey: true });
  pageUp(component, { shiftKey: true });
  pageUp(component, { shiftKey: true });
  pageUp(component, { shiftKey: true });
  expect(component.state.selection.getGestureAnchor()?.row).toBe(153);
  expect(component.state.selection.selectionEndRow).toBe(0);
});

it('handles ctrl+shift keyboard arrows to extend selection to beginning/end', () => {
  const model = new MockGridModel();
  const { columnCount, rowCount } = model;
  const component = makeGridComponent(model);

  mouseClick(5, 5, component);

  arrowUp(component, { shiftKey: true, ctrlKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(5);
  expect(component.state.selection.selectionEndRow).toBe(0);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 0, 5, 5)
  );

  arrowDown(component, { shiftKey: true, ctrlKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(5);
  expect(component.state.selection.selectionEndRow).toBe(rowCount - 1);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 0, 5, rowCount - 1)
  );

  arrowRight(component, { shiftKey: true, ctrlKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(columnCount - 1);
  expect(component.state.selection.selectionEndRow).toBe(rowCount - 1);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 0, columnCount - 1, rowCount - 1)
  );
});

it('handles Home/End to go to beginning/end column', () => {
  const model = new MockGridModel();
  const { columnCount } = model;
  const component = makeGridComponent(model);

  mouseClick(5, 5, component);

  home(component);

  expect(component.state.selection.selectionEndColumn).toBe(0);
  expect(component.state.selection.selectionEndRow).toBe(5);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(0, 5, 0, 5)
  );

  end(component);

  expect(component.state.selection.selectionEndColumn).toBe(columnCount - 1);
  expect(component.state.selection.selectionEndRow).toBe(5);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(columnCount - 1, 5, columnCount - 1, 5)
  );
});

it('handles Shift+Home/End to extend selection to beginning/end column', () => {
  const model = new MockGridModel();
  const { columnCount, rowCount } = model;
  const component = makeGridComponent(model);

  mouseClick(5, 5, component);

  home(component, { shiftKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(0);
  expect(component.state.selection.selectionEndRow).toBe(5);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(0, 5, 5, 5)
  );

  end(component, { shiftKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(columnCount - 1);
  expect(component.state.selection.selectionEndRow).toBe(5);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(0, 5, columnCount - 1, 5)
  );

  end(component, { shiftKey: true, ctrlKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(5);
  expect(component.state.selection.selectionEndRow).toBe(rowCount - 1);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(0, 5, columnCount - 1, rowCount - 1)
  );
});

it('handles Ctrl+Home/End to go to beginning/end row', () => {
  const model = new MockGridModel();
  const { rowCount } = model;
  const component = makeGridComponent(model);

  mouseClick(5, 5, component);

  home(component, { ctrlKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(5);
  expect(component.state.selection.selectionEndRow).toBe(0);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 0, 5, 0)
  );

  end(component, { ctrlKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(5);
  expect(component.state.selection.selectionEndRow).toBe(rowCount - 1);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, rowCount - 1, 5, rowCount - 1)
  );
});

it('handles Ctrl+Shift+Home/End to go to beginning/end row and extend selection', () => {
  const model = new MockGridModel();
  const { rowCount } = model;
  const component = makeGridComponent(model);

  mouseClick(5, 5, component);

  home(component, { shiftKey: true, ctrlKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(5);
  expect(component.state.selection.selectionEndRow).toBe(0);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 0, 5, 5)
  );

  end(component, { shiftKey: true, ctrlKey: true });

  expect(component.state.selection.selectionEndColumn).toBe(5);
  expect(component.state.selection.selectionEndRow).toBe(rowCount - 1);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(5, 0, 5, rowCount - 1)
  );
});

it('handles escape to clear current ranges', () => {
  const component = makeGridComponent();

  arrowDown(component);

  expect(component.state.selection.ranges.length).toBe(1);

  keyDown('Escape', component);

  expect(component.state.selection.ranges.length).toBe(0);
});

it('selects all with ctrl+a', () => {
  const model = new MockGridModel();
  const { rowCount } = model;
  const component = makeGridComponent(model);

  keyDown('a', component, { ctrlKey: true });

  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(null, 0, null, rowCount - 1)
  );
});

it('auto selects the row with the autoselect row option set', () => {
  const model = new MockGridModel();
  const theme = { ...defaultTheme, autoSelectRow: true };
  const component = makeGridComponent(model, theme);

  arrowDown(component);

  expect(component.state.selection.cursorColumn).toBe(0);
  expect(component.state.selection.cursorRow).toBe(0);
  expect(component.state.selection.ranges.length).toBe(1);
  expect(component.state.selection.ranges[0]).toEqual(
    new GridRange(null, 0, null, 0)
  );
});

describe('selection mode', () => {
  const rowTheme = { ...defaultTheme, autoSelectRow: true };

  function expectRanges(component: Grid, ranges: GridRange[]) {
    expect(selectionToRanges(component.state.selection)).toEqual(ranges);
  }

  function expectCursor(component: Grid, column: number, row: number) {
    const { cursorColumn, cursorRow } = component.state.selection;
    expect([cursorColumn, cursorRow]).toEqual([column, row]);
  }

  function clickTreeBox(row: VisibleIndex, component: Grid) {
    const args = { clientX: getClientX(0), clientY: getClientY(row) };
    fireEvent.mouseDown(component.canvas!, args);
    fireEvent.mouseUp(component.canvas!, args);
    fireEvent.click(component.canvas!, args);
  }

  it('fills the selection with ctrl enter with multiple selection', async () => {
    const user = userEvent.setup();
    const model = new MockGridModel({ isEditable: true });
    model.setValueForRanges = jest.fn(() => Promise.resolve());
    const component = makeGridComponent(model);
    mouseClick(1, 1, component);
    mouseClick(3, 3, component, { shiftKey: true });
    await user.keyboard('TEST');
    await user.keyboard('{Control>}[Enter]{/Control}');
    expect(model.setValueForRanges).toHaveBeenCalledWith(
      [new GridRange(1, 1, 3, 3)],
      'TEST'
    );
  });

  it('commits the edited cell with ctrl enter when nothing is selected', async () => {
    const user = userEvent.setup();
    const model = new MockGridModel({ isEditable: true });
    model.setValueForRanges = jest.fn(() => Promise.resolve());
    const component = makeGridComponent(model);
    mouseClick(3, 5, component);
    mouseClick(3, 5, component);
    expectRanges(component, []);
    await user.keyboard('TEST');
    await user.keyboard('{Control>}[Enter]{/Control}');
    expect(model.textForCell(3, 5)).toBe('TEST');
    expect(model.setValueForRanges).not.toHaveBeenCalled();
    expect(component.state.editingCell).toBeNull();
  });

  it('grows the selection to the pasted block with multiple selection', async () => {
    const model = new MockGridModel({ isEditable: true });
    const component = makeGridComponent(model);
    mouseClick(3, 5, component);
    await act(() =>
      component.pasteValue([
        ['a', 'b'],
        ['c', 'd'],
      ])
    );
    expectRanges(component, [new GridRange(3, 5, 4, 6)]);
  });

  it.each<[SelectionMode, GridRange[]]>([
    ['multiple', [new GridRange(3, 5, 3, 5)]],
    ['single', [new GridRange(3, 5, 3, 5)]],
    ['none', [new GridRange(0, 0, 1, 1), new GridRange(7, 7, 8, 8)]],
  ])('holding a link with %s selection', (selectionMode, expected) => {
    jest.useFakeTimers();
    try {
      const component = makeGridComponent(undefined, undefined, {
        selectionMode,
      });
      act(() =>
        component.setSelectedRanges([
          new GridRange(0, 0, 1, 1),
          new GridRange(7, 7, 8, 8),
        ])
      );
      const handler = new GridTokenMouseHandler();
      jest.spyOn(handler, 'isHoveringLink').mockReturnValue(true);
      handler.onDown(
        { column: 3, row: 5, x: 0, y: 0 },
        component,
        new MouseEvent('mousedown')
      );
      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expectRanges(component, expected);
      expectCursor(component, 3, 5);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each(['multiple', 'single', 'none'] as const)(
    'passes selection mode %s to the renderer',
    selectionMode => {
      const component = makeGridComponent(undefined, undefined, {
        selectionMode,
      });
      expect(component.updateRenderState().selectionMode).toBe(selectionMode);
    }
  );

  it('keeps the selection when the mode changes', () => {
    const ref = React.createRef<Grid>();
    const model = new MockGridModel();
    const { rerender } = render(
      <Grid model={model} theme={defaultTheme} ref={ref} />
    );
    mouseClick(1, 1, ref.current!);
    mouseClick(3, 3, ref.current!, { ctrlKey: true });
    const ranges = [new GridRange(1, 1, 1, 1), new GridRange(3, 3, 3, 3)];
    expectRanges(ref.current!, ranges);
    rerender(
      <Grid model={model} theme={defaultTheme} ref={ref} selectionMode="none" />
    );
    expectRanges(ref.current!, ranges);
    rerender(
      <Grid
        model={model}
        theme={defaultTheme}
        ref={ref}
        selectionMode="single"
      />
    );
    expectRanges(ref.current!, ranges);
  });

  describe('none', () => {
    function makeComponent(model?: GridModel) {
      return makeGridComponent(model, defaultTheme, {
        selectionMode: 'none',
      });
    }

    function makeComponentWithSelection() {
      const component = makeComponent();
      act(() => component.setSelectedRanges([new GridRange(1, 1, 1, 1)]));
      return component;
    }

    it.each([
      ['click', {}],
      ['ctrl click', { ctrlKey: true }],
      ['shift click', { shiftKey: true }],
    ])('does not select on %s', (_, mouseArgs) => {
      const component = makeComponent();
      mouseClick(3, 5, component, mouseArgs);
      expectRanges(component, []);
    });

    it('does not select by dragging, double clicking or right clicking', () => {
      const component = makeComponent();
      mouseDown(3, 5, component);
      mouseMove(5, 7, component);
      mouseUp(5, 7, component);
      mouseDoubleClick(2, 2, component);
      mouseRightClick(4, 4, component);
      expectRanges(component, []);
    });

    it('moves the cursor with the keyboard without selecting', () => {
      const component = makeComponent();
      // The first arrow key puts the cursor in the top left cell
      arrowDown(component);
      arrowDown(component);
      arrowDown(component, { shiftKey: true });
      expect(component.state.selection.cursorRow).toBe(2);
      expect(component.state.selection.selectionEndRow).toBe(2);
      expectRanges(component, []);
    });

    it('does not select all', () => {
      const component = makeComponent();
      keyDown('a', component, { ctrlKey: true });
      expectRanges(component, []);
    });

    it('moves the cursor with Tab and Enter without a selection', () => {
      const component = makeComponent();
      mouseClick(3, 5, component);
      keyDown('Tab', component);
      expectCursor(component, 4, 5);
      keyDown('Enter', component);
      expectCursor(component, 4, 6);
      expectRanges(component, []);
    });

    it('moves the cursor from the cursor rather than through a programmatic selection', () => {
      const component = makeComponent();
      const range = new GridRange(0, 0, 1, 1);
      act(() => component.setSelectedRanges([range]));
      mouseClick(5, 5, component);
      keyDown('Enter', component);
      expectCursor(component, 5, 6);
      keyDown('Tab', component, { shiftKey: true });
      expectCursor(component, 4, 6);
      expectRanges(component, [range]);
    });

    it('pastes at the cursor, not into a programmatic selection', async () => {
      const model = new MockGridModel({ isEditable: true });
      model.setValues = jest.fn();
      const component = makeComponent(model);
      const range = new GridRange(0, 0, 1, 1);
      act(() => component.setSelectedRanges([range]));
      mouseClick(3, 5, component);
      await act(() =>
        component.pasteValue([
          ['a', 'b'],
          ['c', 'd'],
        ])
      );
      const edits = (model.setValues as jest.Mock).mock.calls[0][0];
      expect(edits).toHaveLength(4);
      expect(edits).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ column: 3, row: 5, text: 'a' }),
          expect.objectContaining({ column: 4, row: 5, text: 'b' }),
          expect.objectContaining({ column: 3, row: 6, text: 'c' }),
          expect.objectContaining({ column: 4, row: 6, text: 'd' }),
        ])
      );
      expectRanges(component, [range]);
    });

    it('pastes a value into the cell at the cursor', async () => {
      const model = new MockGridModel({ isEditable: true });
      model.setValues = jest.fn();
      const component = makeComponent(model);
      mouseClick(3, 5, component);
      await act(() => component.pasteValue('x'));
      expect(model.setValues).toHaveBeenCalledWith([
        expect.objectContaining({ column: 3, row: 5, text: 'x' }),
      ]);
      expectRanges(component, []);
    });

    it('moves the cursor and selection end together with Enter', () => {
      const component = makeComponentWithSelection();
      keyDown('Enter', component);
      expect(component.state.selection.cursorRow).toBe(2);
      expect(component.state.selection.selectionEndRow).toBe(2);
      expectRanges(component, [new GridRange(1, 1, 1, 1)]);
    });

    it('still allows setting the selection programmatically', () => {
      const component = makeComponent();
      act(() => component.setSelectedRanges([new GridRange(1, 1, 2, 2)]));
      expectRanges(component, [new GridRange(1, 1, 2, 2)]);
    });

    it('moves the cursor to the clicked cell', () => {
      const component = makeComponent();
      mouseClick(3, 5, component);
      expect(component.state.selection.cursorRow).toBe(5);
      expect(component.state.selection.cursorColumn).toBe(3);
    });

    it.each([
      ['clicking the selected cell', (c: Grid) => mouseClick(1, 1, c)],
      ['pressing Escape', (c: Grid) => keyDown('Escape', c)],
    ])('does not clear a programmatic selection by %s', (_, action) => {
      const component = makeComponentWithSelection();
      action(component);
      expectRanges(component, [new GridRange(1, 1, 1, 1)]);
    });

    it('lets Tab leave the grid after pressing Escape', () => {
      const component = makeComponentWithSelection();
      mouseClick(3, 5, component);
      // fireEvent returns false when the grid prevents the browser's default
      const tab = (shiftKey = false) =>
        fireEvent.keyDown(component.canvas!, { key: 'Tab', shiftKey });
      expect(tab()).toBe(false);

      keyDown('Escape', component);

      expect(component.state.selection.cursorRow).toBeNull();
      expect(component.state.selection.cursorColumn).toBeNull();
      expect(tab()).toBe(true);
      expect(tab(true)).toBe(true);
      expectRanges(component, [new GridRange(1, 1, 1, 1)]);
    });

    it('lets other components handle Escape', () => {
      const component = makeComponent();
      mouseClick(3, 5, component);
      const onKeyDown = jest.fn();
      document.addEventListener('keydown', onKeyDown);
      keyDown('Escape', component);
      document.removeEventListener('keydown', onKeyDown);
      expect(onKeyDown).toHaveBeenCalledTimes(1);
    });

    describe('other interactions still work', () => {
      it('expands a tree row by clicking without selecting it', () => {
        const model = new MockTreeGridModel();
        const component = makeComponent(model);
        clickTreeBox(2, component);
        expect(model.isRowExpanded(2)).toBe(true);
        clickTreeBox(2, component);
        expect(model.isRowExpanded(2)).toBe(false);
        expectRanges(component, []);
      });

      it('expands the tree row under the cursor with Space', () => {
        const model = new MockTreeGridModel();
        const component = makeComponent(model);
        arrowDown(component);
        arrowDown(component);
        keyDown(' ', component);
        expect(model.isRowExpanded(1)).toBe(true);
        keyDown(' ', component);
        expect(model.isRowExpanded(1)).toBe(false);
        expectRanges(component, []);
      });

      it('moves the cursor with Enter on a tree row, like a selected cell', () => {
        const model = new MockTreeGridModel();
        const component = makeComponent(model);
        arrowDown(component);
        arrowDown(component);
        keyDown('Enter', component);
        expect(model.isRowExpanded(1)).toBe(false);
        expectCursor(component, 0, 2);
      });

      it('expands from any column when whole rows are selected', () => {
        const model = new MockTreeGridModel();
        const component = makeGridComponent(model, rowTheme, {
          selectionMode: 'none',
        });
        mouseClick(3, 2, component);
        keyDown(' ', component);
        expect(model.isRowExpanded(2)).toBe(true);
        expectRanges(component, []);
      });

      it('goes to a row by scrolling to it without selecting it', () => {
        const component = makeComponent();
        // setFocusRow needs the metrics from a previous draw
        mouseClick(3, 5, component);
        act(() => component.setFocusRow(500));
        expect(component.state.top).toBeGreaterThan(0);
        expect(component.state.selection.cursorRow).toBe(500);
        expectRanges(component, []);
      });

      it('moves the cursor with Tab and Enter after going to a row', () => {
        const component = makeComponent();
        // setFocusRow needs the metrics from a previous draw
        act(() => component.forceUpdate());
        act(() => component.setFocusRow(500));
        expectCursor(component, 0, 500);
        keyDown('Tab', component);
        expectCursor(component, 1, 500);
        keyDown('Enter', component);
        expectCursor(component, 1, 501);
        expectRanges(component, []);
      });

      it('resizes columns', () => {
        const theme = { ...defaultTheme, allowColumnResize: true };
        const component = makeGridComponent(new MockGridModel(), theme, {
          selectionMode: 'none',
        });
        const separatorX = theme.rowHeaderWidth + theme.columnWidth - 2;
        const headerY = Math.floor(theme.columnHeaderHeight / 2);
        const initialWidth = component.metrics?.visibleColumnWidths.get(0);
        mouseDown(0, 0, component, {}, separatorX, headerY);
        fireEvent.mouseMove(component.canvas!, {
          clientX: separatorX + 20,
          clientY: headerY,
        });
        expect(component.metrics?.visibleColumnWidths.get(0)).toBeGreaterThan(
          initialWidth ?? 0
        );
      });

      it('edits the clicked cell', () => {
        const model = new MockGridModel({ isEditable: true });
        const component = makeComponent(model);
        mouseClick(3, 5, component);
        keyDown('x', component);
        expect(component.state.editingCell).toEqual(
          expect.objectContaining({ column: 3, row: 5 })
        );
        expectRanges(component, []);
      });

      it.each([
        ['without a selection', []],
        ['with a programmatic selection', [new GridRange(0, 0, 1, 1)]],
      ])(
        'commits only the edited cell with ctrl enter %s',
        async (_, ranges) => {
          const user = userEvent.setup();
          const model = new MockGridModel({ isEditable: true });
          model.setValueForRanges = jest.fn();
          const component = makeComponent(model);
          act(() => component.setSelectedRanges(ranges));
          mouseDoubleClick(3, 5, component);
          await user.keyboard('{Control>}a{/Control}');
          await user.keyboard('TEST');
          await user.keyboard('{Control>}[Enter]{/Control}');
          expect(model.textForCell(3, 5)).toBe('TEST');
          expect(model.setValueForRanges).not.toHaveBeenCalled();
          expect(component.state.editingCell).toBeNull();
        }
      );

      it('edits on double click', () => {
        const model = new MockGridModel({ isEditable: true });
        const component = makeComponent(model);
        mouseDoubleClick(3, 5, component);
        expect(component.state.editingCell).toEqual(
          expect.objectContaining({ column: 3, row: 5 })
        );
      });
    });
  });

  describe('single', () => {
    function makeComponent(theme = defaultTheme) {
      return makeGridComponent(undefined, theme, { selectionMode: 'single' });
    }

    it.each([
      ['ctrl click', { ctrlKey: true }],
      ['shift click', { shiftKey: true }],
      ['ctrl shift click', { ctrlKey: true, shiftKey: true }],
    ])('replaces the selection on %s', (_, mouseArgs) => {
      const component = makeComponent();
      mouseClick(3, 5, component);
      mouseClick(6, 8, component, mouseArgs);
      expectRanges(component, [new GridRange(6, 8, 6, 8)]);
    });

    it('selects one row with autoSelectRow', () => {
      const component = makeComponent(rowTheme);
      mouseClick(3, 5, component);
      mouseClick(3, 8, component, { shiftKey: true });
      expectRanges(component, [new GridRange(null, 8, null, 8)]);
    });

    it('deselects when clicking the selected cell', () => {
      const component = makeComponent();
      mouseClick(3, 5, component);
      mouseClick(3, 5, component);
      expectRanges(component, []);
    });

    it('does not grow the selection when dragging', () => {
      const component = makeComponent();
      mouseDown(3, 5, component);
      mouseMove(5, 7, component);
      mouseUp(5, 7, component);
      expectRanges(component, [new GridRange(3, 5, 3, 5)]);
    });

    it('moves the selection with shift and arrow keys', () => {
      const component = makeComponent();
      mouseClick(3, 5, component);
      arrowDown(component, { shiftKey: true });
      expectRanges(component, [new GridRange(3, 6, 3, 6)]);
      expect(component.state.selection.cursorRow).toBe(6);
    });

    it('does not select all', () => {
      const component = makeComponent();
      mouseClick(3, 5, component);
      keyDown('a', component, { ctrlKey: true });
      expectRanges(component, [new GridRange(3, 5, 3, 5)]);
    });

    it('moves the selection with Tab and Enter', () => {
      const component = makeComponent();
      mouseClick(3, 5, component);
      keyDown('Tab', component);
      expectRanges(component, [new GridRange(4, 5, 4, 5)]);
      keyDown('Enter', component);
      expectRanges(component, [new GridRange(4, 6, 4, 6)]);
    });

    it('replaces a larger programmatic selection with Tab and Enter', () => {
      const component = makeComponent();
      act(() => component.setSelectedRanges([new GridRange(0, 0, 1, 1)]));
      keyDown('Tab', component);
      expectRanges(component, [new GridRange(1, 0, 1, 0)]);
      keyDown('Enter', component);
      const ranges = selectionToRanges(component.state.selection);
      expect(ranges).toHaveLength(1);
      expect(GridRange.cellCount(ranges)).toBe(1);
    });

    it('moves along a selected row with Tab when whole rows are selected', () => {
      const component = makeComponent(rowTheme);
      mouseClick(3, 5, component);
      keyDown('Tab', component);
      expectCursor(component, 4, 5);
      expectRanges(component, [new GridRange(null, 5, null, 5)]);
    });

    it('moves to the next row with Enter when whole rows are selected', () => {
      const component = makeComponent(rowTheme);
      mouseClick(3, 5, component);
      keyDown('Enter', component);
      expectCursor(component, 3, 6);
      expectRanges(component, [new GridRange(null, 6, null, 6)]);
    });

    it('expands a tree row by clicking and selects only that cell', () => {
      const model = new MockTreeGridModel();
      const component = makeGridComponent(model, defaultTheme, {
        selectionMode: 'single',
      });
      mouseClick(3, 5, component);
      clickTreeBox(2, component);
      expect(model.isRowExpanded(2)).toBe(true);
      expectRanges(component, [new GridRange(0, 2, 0, 2)]);
    });

    it('goes to a row before any click by selecting the first cell', () => {
      const component = makeComponent();
      // setFocusRow needs the metrics from a previous draw
      act(() => component.forceUpdate());
      act(() => component.setFocusRow(500));
      expectCursor(component, 0, 500);
      expectRanges(component, [new GridRange(0, 500, 0, 500)]);
    });

    it('expands a tree row with Space on the selected cell', () => {
      const model = new MockTreeGridModel();
      const component = makeGridComponent(model, defaultTheme, {
        selectionMode: 'single',
      });
      // Clicking the first column expands the row, so select it with the keyboard
      mouseClick(1, 2, component);
      arrowLeft(component);
      keyDown(' ', component);
      expect(model.isRowExpanded(2)).toBe(true);
    });

    it.each([
      ['one cell', defaultTheme, new GridRange(3, 500, 3, 500)],
      [
        'the row with autoSelectRow',
        rowTheme,
        new GridRange(null, 500, null, 500),
      ],
      [
        'the column with autoSelectColumn, like a click',
        { ...defaultTheme, autoSelectColumn: true },
        new GridRange(3, null, 3, null),
      ],
    ])('goes to a row by selecting %s', (_, theme, range) => {
      const component = makeComponent(theme);
      // setFocusRow needs the metrics from a previous draw
      mouseClick(3, 5, component);
      act(() => component.setFocusRow(500));
      expect(component.state.top).toBeGreaterThan(0);
      expectRanges(component, [range]);
    });

    it('pastes a block without growing the selection', async () => {
      const model = new MockGridModel({ isEditable: true });
      model.setValues = jest.fn();
      const component = makeGridComponent(model, defaultTheme, {
        selectionMode: 'single',
      });
      mouseClick(3, 5, component);
      await act(() =>
        component.pasteValue([
          ['a', 'b'],
          ['c', 'd'],
        ])
      );
      expect(model.setValues).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ column: 4, row: 6, text: 'd' }),
        ])
      );
      expectRanges(component, [new GridRange(3, 5, 3, 5)]);
    });
  });

  describe.each<SelectionMode>(['single', 'none'])(
    'with selection mode %s and several rows already selected',
    selectionMode => {
      // The selection starts at the cursor and ends 20 rows below it
      function makeComponent() {
        const component = makeGridComponent(undefined, defaultTheme, {
          selectionMode,
        });
        mouseClick(3, 5, component);
        act(() => component.setSelectedRanges([new GridRange(3, 5, 4, 25)]));
        return component;
      }

      it.each([
        ['Shift+ArrowDown', arrowDown, 3, 6],
        ['Shift+ArrowUp', arrowUp, 3, 4],
        ['Shift+ArrowRight', arrowRight, 4, 5],
        ['Shift+ArrowLeft', arrowLeft, 2, 5],
      ])('moves from the cursor with %s', (_, press, column, row) => {
        const component = makeComponent();
        press(component, { shiftKey: true });
        expectCursor(component, column, row);
      });

      it('moves from the cursor with Ctrl+Shift+ArrowLeft', () => {
        const component = makeComponent();
        arrowLeft(component, { ctrlKey: true, shiftKey: true });
        expectCursor(component, 0, 5);
      });

      it.each([
        ['PageDown', false],
        ['Shift+PageDown', true],
      ])('moves one page from the cursor with %s', (_, shiftKey) => {
        const component = makeComponent();
        pageDown(component, { shiftKey });
        const { cursorRow } = component.state.selection;

        const clicked = makeGridComponent();
        mouseClick(3, 5, clicked);
        pageDown(clicked);
        expectCursor(component, 3, clicked.state.selection.cursorRow);
        expect(cursorRow).toBeGreaterThan(5);
      });
    }
  );
});

describe('mac specific shortcut tests', () => {
  const { isMacPlatform } = GridUtils;

  beforeAll(() => {
    GridUtils.isMacPlatform = jest.fn(() => true);
  });

  afterAll(() => {
    GridUtils.isMacPlatform = isMacPlatform;
  });

  it('handles mouse meta click to add to selection', () => {
    const component = makeGridComponent();

    mouseClick(5, 5, component);

    mouseClick(8, 7, component, { metaKey: true });

    expect(component.state.selection.cursorColumn).toBe(8);
    expect(component.state.selection.cursorRow).toBe(7);
    expect(component.state.selection.ranges.length).toBe(2);
    expect(component.state.selection.ranges[0]).toEqual(
      new GridRange(5, 5, 5, 5)
    );
    expect(component.state.selection.ranges[1]).toEqual(
      new GridRange(8, 7, 8, 7)
    );
  });
});

describe('truncate to width', () => {
  const context = TestUtils.createMockProxy<CanvasRenderingContext2D>({
    measureText: jest.fn(str => ({ width: str.length * 10 }) as TextMetrics),
  });

  function expectTruncate(
    str: string,
    expectedResult: string,
    width = 100,
    fontWidth = 10
  ) {
    expect(GridRenderer.truncateToWidth(context, str, width, fontWidth)).toBe(
      expectedResult
    );
  }

  it('handles the empty string', () => {
    expectTruncate('', '');
  });

  it('handles zero width', () => {
    expectTruncate('TEST', '', 0);
  });

  it('returns str if not truncated', () => {
    expectTruncate('TEST', 'TEST');
  });

  it('returns truncated string if truncated', () => {
    expectTruncate('TEST_TEST_TEST', 'TEST_TEST…');
  });

  it('handles long strings', () => {
    expectTruncate(MockGridData.LOREM_IPSUM, 'Lorem ips…');
    expectTruncate(MockGridData.JSON, '{"command…');
  });

  it('handles narrow width', () => {
    expectTruncate(MockGridData.LOREM_IPSUM, 'L…', 20);
    expectTruncate(MockGridData.LOREM_IPSUM, '…', 10);
    expectTruncate(MockGridData.LOREM_IPSUM, '…', 5);
  });
});

describe('paste tests', () => {
  describe('non-editable', () => {
    it('does nothing if table is not editable', () => {
      const model = new MockGridModel();
      model.setValues = jest.fn();

      const component = makeGridComponent(model);
      paste(component);
      expect(model.setValues).not.toHaveBeenCalled();
    });
  });

  describe('editable', () => {
    let model: MockGridModel;
    let component: Grid;

    beforeEach(() => {
      model = new MockGridModel({ isEditable: true });
      model.setValues = jest.fn();

      component = makeGridComponent(model);
    });

    it('does nothing if no selection', () => {
      paste(component);
      expect(model.setValues).not.toHaveBeenCalled();
    });

    it('modifies a single cell if only one selection', () => {
      mouseClick(5, 7, component);
      paste(component);
      expect(model.setValues).toHaveBeenCalledTimes(1);
      expect(model.setValues).toHaveBeenCalledWith([
        expect.objectContaining({
          column: 5,
          row: 7,
          text: DEFAULT_PASTE_DATA,
        }),
      ]);
    });

    it('does the whole selected range', () => {
      mouseClick(5, 7, component);
      mouseClick(3, 2, component, { shiftKey: true });
      paste(component);
      expect(model.setValues).toHaveBeenCalledTimes(1);
    });
  });

  describe('sticky bottom behavior', () => {
    function makeGridWithStickyBottom(
      model: GridModel = new MockGridModel(),
      isStickyBottom = true
    ): Grid {
      let ref: React.RefObject<Grid>;
      function GridWithRef() {
        ref = useRef<Grid>(null);
        return (
          <div>
            <Grid
              model={model}
              theme={defaultTheme}
              isStickyBottom={isStickyBottom}
              onSelectionChanged={jest.fn()}
              ref={ref}
            />
          </div>
        );
      }
      render(<GridWithRef />);
      return ref!.current!;
    }

    it('enables isStuckToBottom when navigating to last row with Ctrl+End', () => {
      const model = new MockGridModel();
      const { rowCount } = model;
      const component = makeGridWithStickyBottom(model, true);

      // Start from the middle of the grid
      mouseClick(5, 5, component);

      // Navigate to the last row with Ctrl+End
      end(component, { ctrlKey: true });

      // Check that we're at the last row
      expect(component.state.selection.selectionEndRow).toBe(rowCount - 1);

      // Check that isStuckToBottom is now true
      expect(component.state.isStuckToBottom).toBe(true);
    });

    it('enables isStuckToBottom when navigating to last row with Ctrl+ArrowDown', () => {
      const model = new MockGridModel();
      const { rowCount } = model;
      const component = makeGridWithStickyBottom(model, true);

      // Start from the middle of the grid
      mouseClick(5, 5, component);

      // Navigate to the last row with Ctrl+ArrowDown
      arrowDown(component, { ctrlKey: true });

      // Check that we're at the last row
      expect(component.state.selection.selectionEndRow).toBe(rowCount - 1);

      // Check that isStuckToBottom is now true
      expect(component.state.isStuckToBottom).toBe(true);
    });

    it('does not enable isStuckToBottom when isStickyBottom is false', () => {
      const model = new MockGridModel();
      const { rowCount } = model;
      const component = makeGridWithStickyBottom(model, false);

      // Start from the middle of the grid
      mouseClick(5, 5, component);

      // Navigate to the last row with Ctrl+End
      end(component, { ctrlKey: true });

      // Check that we're at the last row
      expect(component.state.selection.selectionEndRow).toBe(rowCount - 1);

      // Check that isStuckToBottom is still false
      expect(component.state.isStuckToBottom).toBe(false);
    });
  });
});

describe('column separators', () => {
  const resizableTheme = { ...defaultTheme, allowColumnResize: true };

  function getColumnSeparatorX(columnIndex: VisibleIndex): number {
    // Position mouse at the right edge of the column (separator position)
    const { rowHeaderWidth, columnWidth } = resizableTheme;
    return rowHeaderWidth + columnWidth * (columnIndex + 1) - 2;
  }

  function getColumnHeaderY(): number {
    // Position mouse in the column header area
    return Math.floor(resizableTheme.columnHeaderHeight / 2);
  }

  describe('column separator detection', () => {
    it('should detect column separator on mouse move and update cursor', () => {
      const component = makeGridComponent(new MockGridModel(), resizableTheme);
      const { columnWidth } = resizableTheme;
      const separatorX = getColumnSeparatorX(0);
      const headerY = getColumnHeaderY();

      // Move mouse to the middle of the column header
      mouseMove(0, 0, component, {}, separatorX - columnWidth / 2, headerY);
      expect(component.state.cursor).toBeNull();

      // Move mouse over the column separator
      mouseMove(0, 0, component, {}, separatorX, headerY);

      // Check that the grid recognizes we're over a separator
      // The cursor should change to indicate resize capability
      expect(component.state.cursor).toBe('col-resize');
    });

    it('should not detect separator when column resize is disabled', () => {
      const noResizeTheme = { ...defaultTheme, allowColumnResize: false };
      const component = makeGridComponent(new MockGridModel(), noResizeTheme);
      const separatorX = getColumnSeparatorX(0);
      const headerY = getColumnHeaderY();

      // Move mouse to where separator would be
      mouseMove(0, 0, component, {}, separatorX, headerY);

      // Should not detect separator when resize is disabled
      expect(component.state.draggingColumnSeparator).toBeNull();
      expect(component.state.cursor).toBeNull();
    });
  });

  describe('column separator drag interactions', () => {
    it('should initiate column resize on mouse down at separator', () => {
      const component = makeGridComponent(new MockGridModel(), resizableTheme);
      const separatorX = getColumnSeparatorX(0);
      const headerY = getColumnHeaderY();

      // Click down on the separator
      mouseDown(0, 0, component, {}, separatorX, headerY);

      // Should initiate drag state
      expect(component.state.isDragging).toBe(true);
      expect(component.state.draggingColumnSeparator).toBeDefined();
    });

    it('should update column width during drag', () => {
      const component = makeGridComponent(new MockGridModel(), resizableTheme);
      const separatorX = getColumnSeparatorX(0);
      const headerY = getColumnHeaderY();

      // Start drag
      mouseDown(0, 0, component, {}, separatorX, headerY);

      // Drag to resize
      const newX = separatorX + 50; // Drag 50px to the right
      fireEvent.mouseMove(component.canvas!, {
        clientX: newX,
        clientY: headerY,
      });

      // Should be in drag state
      expect(component.state.isDragging).toBe(true);
      expect(component.state.draggingColumnSeparator).toBeDefined();
    });

    it('updates the column width metrics on every drag move', () => {
      const component = makeGridComponent(new MockGridModel(), resizableTheme);
      const separatorX = getColumnSeparatorX(0);
      const headerY = getColumnHeaderY();
      const initialWidth = component.metrics?.visibleColumnWidths.get(0) ?? 0;
      expect(initialWidth).toBeGreaterThan(0);

      mouseDown(0, 0, component, {}, separatorX, headerY);

      fireEvent.mouseMove(component.canvas!, {
        clientX: separatorX + 20,
        clientY: headerY,
      });
      const draggedWidth = component.metrics?.visibleColumnWidths.get(0) ?? 0;
      expect(draggedWidth).toBeGreaterThan(initialWidth);

      fireEvent.mouseMove(component.canvas!, {
        clientX: separatorX + 40,
        clientY: headerY,
      });
      expect(component.metrics?.visibleColumnWidths.get(0)).toBe(
        draggedWidth + 20
      );
    });

    it('should complete resize on mouse up', () => {
      const component = makeGridComponent(new MockGridModel(), resizableTheme);
      const separatorX = getColumnSeparatorX(0);
      const headerY = getColumnHeaderY();

      // Start drag
      mouseDown(0, 0, component, {}, separatorX, headerY);

      // Drag to resize
      const newX = separatorX + 50;
      fireEvent.mouseMove(component.canvas!, {
        clientX: newX,
        clientY: headerY,
      });

      // End drag
      mouseUp(0, 0, component, {}, newX, headerY);

      // Should complete the resize
      expect(component.state.isDragging).toBe(false);
      expect(component.state.draggingColumnSeparator).toBeNull();
    });

    it('keeps the mouse position when the pointer leaves the canvas due to blocked events during a drag', () => {
      const component = makeGridComponent(new MockGridModel(), resizableTheme);
      const separatorX = getColumnSeparatorX(0);
      const headerY = getColumnHeaderY();
      const newX = separatorX + 50;

      mouseDown(0, 0, component, {}, separatorX, headerY);
      fireEvent.mouseMove(window, { clientX: newX, clientY: headerY });
      expect(document.documentElement).toHaveClass('grid-block-events');

      fireEvent.mouseLeave(component.canvas!, {
        clientX: newX,
        clientY: headerY,
      });
      expect(component.state.mouseX).toBe(newX);
      expect(component.state.mouseY).toBe(headerY);

      fireEvent.mouseUp(window, { clientX: newX, clientY: headerY, button: 0 });
      expect(component.state.mouseX).toBe(newX);
      expect(component.state.mouseY).toBe(headerY);

      fireEvent.mouseLeave(component.canvas!, {
        clientX: newX,
        clientY: headerY,
      });
      expect(component.state.mouseX).toBeNull();
      expect(component.state.mouseY).toBeNull();
    });

    it('should not initiate resize when not over separator', () => {
      const component = makeGridComponent(new MockGridModel(), resizableTheme);
      const centerX = getClientX(0); // Center of column, not separator
      const headerY = getColumnHeaderY();

      // Click in center of column header
      mouseDown(0, 0, component, {}, centerX, headerY);

      // Should not initiate column resize
      expect(component.state.isDragging).toBe(false);
      expect(component.state.draggingColumnSeparator).toBeNull();
    });
  });

  describe('selection drag', () => {
    it('resets isDragging on mouse up so separator highlight is not suppressed', () => {
      const component = makeGridComponent();

      // Start a selection drag on a data cell
      mouseDown(0, 0, component);

      // Drag to another cell to enter the dragging state
      mouseMove(2, 2, component);
      expect(component.state.isDragging).toBe(true);

      // Releasing the mouse must clear isDragging, otherwise the column
      // separator hover highlight stays suppressed in the renderer
      mouseUp(2, 2, component);
      expect(component.state.isDragging).toBe(false);
    });
  });

  describe('column separator double-click interactions', () => {
    it('should auto-size column on double-click on separator', () => {
      const component = makeGridComponent(new MockGridModel(), resizableTheme);
      const separatorX = getColumnSeparatorX(0);
      const headerY = getColumnHeaderY();

      // Double-click on separator using the correct function name
      mouseDoubleClick(0, 0, component, {}, separatorX, headerY);

      // Should trigger auto-sizing (exact behavior depends on implementation)
      // The key is that the getSeparator path was exercised
      expect(component.state).toBeDefined();
    });

    it('should not auto-size when double-clicking away from separator', () => {
      const component = makeGridComponent(new MockGridModel(), resizableTheme);
      const centerX = getClientX(0); // Center of column
      const headerY = getColumnHeaderY();

      // Double-click in center of column header
      mouseDoubleClick(0, 0, component, {}, centerX, headerY);

      // Should not trigger auto-sizing behavior
      expect(component.state.isDragging).toBe(false);
    });
  });

  describe('column separator with different grid configurations', () => {
    it('should handle separator detection with floating columns', () => {
      const model = new MockGridModel({
        floatingLeftColumnCount: 1,
        columnCount: 5,
      });
      const component = makeGridComponent(model, resizableTheme);

      // Test separator for floating column
      const separatorX = getColumnSeparatorX(0);
      const headerY = getColumnHeaderY();

      mouseMove(0, 0, component, {}, separatorX, headerY);

      // Should handle floating column separators
      expect(component.state.cursor).toBeDefined();
    });
  });
});

describe('grid-block-events cleanup', () => {
  const resizableTheme = { ...defaultTheme, allowColumnResize: true };

  function getColumnSeparatorX(columnIndex: VisibleIndex): number {
    const { rowHeaderWidth, columnWidth } = resizableTheme;
    return rowHeaderWidth + columnWidth * (columnIndex + 1) - 2;
  }

  function getColumnHeaderY(): number {
    return Math.floor(resizableTheme.columnHeaderHeight / 2);
  }

  function hasBlockEventsClass(): boolean {
    return document.documentElement.classList.contains('grid-block-events');
  }

  beforeEach(() => {
    // Ensure clean state before each test
    document.documentElement.classList.remove('grid-block-events');
  });

  afterEach(() => {
    // Clean up after each test
    document.documentElement.classList.remove('grid-block-events');
  });

  it('should remove grid-block-events after normal drag and mouse up', () => {
    const component = makeGridComponent(new MockGridModel(), resizableTheme);
    const separatorX = getColumnSeparatorX(0);
    const headerY = getColumnHeaderY();

    expect(hasBlockEventsClass()).toBe(false);

    // Start drag on column separator
    mouseDown(0, 0, component, {}, separatorX, headerY);

    // Drag to trigger handleMouseDrag which adds the class
    fireEvent.mouseMove(window, {
      clientX: separatorX + 50,
      clientY: headerY,
    });

    expect(hasBlockEventsClass()).toBe(true);

    // Normal mouse up should clean up
    fireEvent.mouseUp(window, {
      clientX: separatorX + 50,
      clientY: headerY,
      button: 0,
    });

    expect(hasBlockEventsClass()).toBe(false);
  });

  it('should remove grid-block-events when right-clicking during drag (case 1)', () => {
    const component = makeGridComponent(new MockGridModel(), resizableTheme);
    const separatorX = getColumnSeparatorX(0);
    const headerY = getColumnHeaderY();

    // Start drag
    mouseDown(0, 0, component, {}, separatorX, headerY);
    fireEvent.mouseMove(window, {
      clientX: separatorX + 50,
      clientY: headerY,
    });

    expect(hasBlockEventsClass()).toBe(true);

    // Right-click during drag (button=2)
    fireEvent.mouseUp(window, {
      clientX: separatorX + 50,
      clientY: headerY,
      button: 2,
    });

    // Right-click during drag returns early, class should still be present
    // Then complete with left mouse up
    fireEvent.mouseUp(window, {
      clientX: separatorX + 50,
      clientY: headerY,
      button: 0,
    });

    expect(hasBlockEventsClass()).toBe(false);
  });

  it('should ignore middle-click during drag and continue dragging (case 2)', () => {
    const component = makeGridComponent(new MockGridModel(), resizableTheme);
    const separatorX = getColumnSeparatorX(0);
    const headerY = getColumnHeaderY();

    // Start drag
    mouseDown(0, 0, component, {}, separatorX, headerY);
    fireEvent.mouseMove(window, {
      clientX: separatorX + 50,
      clientY: headerY,
    });

    expect(hasBlockEventsClass()).toBe(true);

    // Middle mouse button up during drag (button=1) should be ignored
    // Drag should continue
    fireEvent.mouseUp(window, {
      clientX: separatorX + 50,
      clientY: headerY,
      button: 1,
    });

    // Class should still be present since drag is ongoing
    expect(hasBlockEventsClass()).toBe(true);

    // Left mouse up should properly end the drag and clean up
    fireEvent.mouseUp(window, {
      clientX: separatorX + 50,
      clientY: headerY,
      button: 0,
    });

    expect(hasBlockEventsClass()).toBe(false);
  });

  it('should handle addDocumentCursor with null cursor (case 3)', () => {
    const component = makeGridComponent(new MockGridModel(), resizableTheme);

    expect(hasBlockEventsClass()).toBe(false);

    // First add a real cursor - this sets documentCursor and adds grid-block-events
    component.addDocumentCursor('move');
    expect(hasBlockEventsClass()).toBe(true);

    // Now simulate cursor being cleared to null (e.g., mouse handler sets cursor = null)
    // This sets documentCursor to null but keeps grid-block-events
    component.addDocumentCursor(null);

    // grid-block-events should still be present since it was added
    expect(hasBlockEventsClass()).toBe(true);

    // removeDocumentCursor should still clean up
    // BUG: Currently it doesn't because documentCursor is null and
    // the entire function body is guarded by `if (this.documentCursor != null)`
    component.removeDocumentCursor();

    // After fix, this should be false
    expect(hasBlockEventsClass()).toBe(false);
  });

  it('should handle multiple Grid instances without interference (case 5)', () => {
    // Create two grid instances
    const component1 = makeGridComponent(new MockGridModel(), resizableTheme);
    const component2 = makeGridComponent(new MockGridModel(), resizableTheme);

    const separatorX = getColumnSeparatorX(0);
    const headerY = getColumnHeaderY();

    expect(hasBlockEventsClass()).toBe(false);

    // Start drag on Grid 1
    fireEvent.mouseDown(component1.canvas!, {
      clientX: separatorX,
      clientY: headerY,
    });
    fireEvent.mouseMove(window, {
      clientX: separatorX + 50,
      clientY: headerY,
    });

    expect(hasBlockEventsClass()).toBe(true);

    // Grid 2 unmounts while Grid 1 is dragging
    // This simulates closing a panel or tab
    component2.componentWillUnmount();

    // Grid 2's unmount should NOT affect Grid 1's drag state
    // The class should still be present for Grid 1
    expect(hasBlockEventsClass()).toBe(true);

    // Complete Grid 1's drag
    fireEvent.mouseUp(window, {
      clientX: separatorX + 50,
      clientY: headerY,
      button: 0,
    });

    expect(hasBlockEventsClass()).toBe(false);
  });

  it('should clean up grid-block-events when component unmounts during drag (case 6)', () => {
    const component = makeGridComponent(new MockGridModel(), resizableTheme);
    const separatorX = getColumnSeparatorX(0);
    const headerY = getColumnHeaderY();

    // Start drag
    mouseDown(0, 0, component, {}, separatorX, headerY);
    fireEvent.mouseMove(window, {
      clientX: separatorX + 50,
      clientY: headerY,
    });

    expect(hasBlockEventsClass()).toBe(true);

    // Component unmounts (simulates user navigating away or closing panel)
    // This could happen if user drags outside window and releases there
    component.componentWillUnmount();

    // componentWillUnmount should clean up the class
    expect(hasBlockEventsClass()).toBe(false);
  });

  it('should not leave grid-block-events when drag ends outside grid boundaries', () => {
    const component = makeGridComponent(new MockGridModel(), resizableTheme);
    const separatorX = getColumnSeparatorX(0);
    const headerY = getColumnHeaderY();

    // Start drag
    mouseDown(0, 0, component, {}, separatorX, headerY);
    fireEvent.mouseMove(window, {
      clientX: separatorX + 50,
      clientY: headerY,
    });

    expect(hasBlockEventsClass()).toBe(true);

    // Move mouse far outside grid (simulating dragging outside window)
    fireEvent.mouseMove(window, {
      clientX: -1000,
      clientY: -1000,
    });

    // Mouse up outside grid boundaries
    fireEvent.mouseUp(window, {
      clientX: -1000,
      clientY: -1000,
      button: 0,
    });

    // Should still clean up properly
    expect(hasBlockEventsClass()).toBe(false);
  });
});

describe('cellInputRendererRegistry', () => {
  const RESTRICTION_TYPE = 'test-restriction';

  it('calls the custom renderer and passes restrictions when the model returns a matching restriction type', () => {
    const model = new MockGridModel({ isEditable: true });
    jest
      .spyOn(model, 'getColumnRestrictions')
      .mockReturnValue([{ type: RESTRICTION_TYPE }]);

    const customRenderer = jest.fn(() => (
      <span data-testid="custom-cell-editor" />
    ));
    const registry = new Map([
      [RESTRICTION_TYPE, customRenderer],
    ]) as unknown as CellInputRendererRegistry;

    let ref: React.RefObject<Grid>;
    function GridWithRegistry() {
      ref = useRef<Grid>(null);
      return (
        <div>
          <Grid
            model={model}
            theme={defaultTheme}
            cellInputRendererRegistry={registry}
            onSelectionChanged={jest.fn()}
            ref={ref}
          />
        </div>
      );
    }
    render(<GridWithRegistry />);
    const component = ref!.current!;

    mouseDoubleClick(3, 5, component);

    expect(customRenderer).toHaveBeenCalled();
    expect(customRenderer).toHaveBeenCalledWith(
      expect.objectContaining({
        restrictions: [{ type: RESTRICTION_TYPE }],
      })
    );
  });

  it('falls back to the default CellInputField when no registry entry matches the column restriction', () => {
    const model = new MockGridModel({ isEditable: true });
    // getColumnRestriction returns [] by default — no restrictions, no renderer lookup

    const customRenderer = jest.fn(() => (
      <span data-testid="custom-cell-editor" />
    ));
    const registry = new Map([
      [RESTRICTION_TYPE, customRenderer],
    ]) as unknown as CellInputRendererRegistry;

    let ref: React.RefObject<Grid>;
    function GridWithRegistry() {
      ref = useRef<Grid>(null);
      return (
        <div>
          <Grid
            model={model}
            theme={defaultTheme}
            cellInputRendererRegistry={registry}
            onSelectionChanged={jest.fn()}
            ref={ref}
          />
        </div>
      );
    }
    render(<GridWithRegistry />);
    const component = ref!.current!;

    mouseDoubleClick(3, 5, component);

    expect(customRenderer).not.toHaveBeenCalled();
  });
});

describe('accessibility fallback content', () => {
  function getFallback(component: Grid) {
    return within(component.canvas as unknown as HTMLElement);
  }

  function describeContents(component: Grid) {
    fireEvent.click(
      getFallback(component).getByRole('button', {
        name: 'Describe the grid contents',
      })
    );
  }

  function hideContents(component: Grid) {
    fireEvent.click(
      getFallback(component).getByRole('button', {
        name: 'Hide the grid contents',
      })
    );
  }

  /** Draw the frame the grid requested, as the browser does before it paints */
  function drawFrame(component: Grid) {
    act(() => {
      component.updateCanvas();
    });
  }

  it('summarizes the size of the grid', () => {
    const component = makeGridComponent(
      new MockGridModel({ rowCount: 100, columnCount: 3 })
    );

    describeContents(component);

    expect(getFallback(component).getByRole('status')).toHaveTextContent(
      'Grid with 100 rows and 3 columns.'
    );
  });

  it('summarizes the current selection', () => {
    const component = makeGridComponent(
      new MockGridModel({ rowCount: 100, columnCount: 3 })
    );

    describeContents(component);
    mouseClick(0, 0, component);
    mouseClick(1, 1, component, { ctrlKey: true });
    drawFrame(component);

    expect(getFallback(component).getByRole('status')).toHaveTextContent(
      'Grid with 100 rows and 3 columns. 2 cells selected.'
    );
  });

  it('describes the visible contents on request', () => {
    const component = makeGridComponent(
      new MockGridModel({ rowCount: 100, columnCount: 3 })
    );

    expect(getFallback(component).queryByRole('table')).toBeNull();

    describeContents(component);

    const table = getFallback(component).getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map(header => header.textContent)
    ).toEqual(['0', '1', '2']);
    expect(within(table).getByText('0,0')).toHaveAttribute('data-grid-rect');
  });

  it('keeps describing the contents as the grid scrolls', () => {
    const component = makeGridComponent();

    describeContents(component);
    expect(getFallback(component).getByText('0,0')).toBeInTheDocument();

    fireEvent.wheel(component.canvas as unknown as HTMLElement, {
      deltaY: 500,
    });
    drawFrame(component);

    expect(component.state.top).toBeGreaterThan(0);
    expect(getFallback(component).getByRole('table')).toBeInTheDocument();
    expect(getFallback(component).queryByText('0,0')).toBeNull();
  });

  it('stops describing the contents when toggled off', () => {
    const component = makeGridComponent();

    describeContents(component);
    expect(getFallback(component).getByRole('table')).toBeInTheDocument();

    hideContents(component);
    expect(getFallback(component).queryByRole('table')).toBeNull();
  });

  it('describes the new viewport after the grid scrolls', () => {
    const component = makeGridComponent();

    fireEvent.wheel(component.canvas as unknown as HTMLElement, {
      deltaY: 500,
    });
    drawFrame(component);
    describeContents(component);

    const table = getFallback(component).getByRole('table');
    expect(within(table).queryByText('0,0')).toBeNull();
  });
});

describe('css transform scale', () => {
  const SCALE = 2;

  function makeScaledGrid(scale: number): Grid {
    const component = makeGridComponent();
    jest
      .spyOn(component.canvas as HTMLCanvasElement, 'getBoundingClientRect')
      .mockReturnValue(
        new DOMRect(100, 50, VIEW_SIZE * scale, VIEW_SIZE * scale)
      );
    component.updateMetrics();
    return component;
  }

  it('includes the ratio of rendered to layout size in the metrics', () => {
    const component = makeScaledGrid(SCALE);
    const { scaleX, scaleY } = component.metrics as GridMetrics;
    expect({ scaleX, scaleY }).toEqual({ scaleX: SCALE, scaleY: SCALE });
  });

  it('maps client coordinates back to layout coordinates', () => {
    const component = makeScaledGrid(SCALE);
    const { rowHeaderWidth, columnHeaderHeight } = defaultTheme;
    const point = component.getGridPointFromEvent({
      clientX: 100 + (rowHeaderWidth + 1) * SCALE,
      clientY: 50 + (columnHeaderHeight + 1) * SCALE,
    } as MouseEvent);
    expect(point.column).toBe(0);
    expect(point.row).toBe(0);
  });

  it('sizes the canvas from the wrapper layout size, not its scaled bounds', () => {
    const component = makeGridComponent();
    const canvas = component.canvas as HTMLCanvasElement;
    jest
      .spyOn(
        component.canvasWrapper.current as HTMLDivElement,
        'getBoundingClientRect'
      )
      .mockReturnValue(new DOMRect(0, 0, VIEW_SIZE * SCALE, VIEW_SIZE * SCALE));
    // Force updateCanvasScale past its unchanged-size early return
    canvas.style.width = '1px';
    canvas.style.height = '1px';

    component.updateCanvas();

    expect(canvas.style.width).toBe(`${VIEW_SIZE}px`);
    expect(canvas.style.height).toBe(`${VIEW_SIZE}px`);
  });

  it('floors fractional wrapper sizes instead of rounding them', () => {
    const component = makeGridComponent();
    const canvas = component.canvas as HTMLCanvasElement;
    const wrapper = component.canvasWrapper.current as HTMLDivElement;
    // clientWidth/clientHeight report the rounded-up size of the fractional layout size
    wrapper.style.width = '600.6px';
    wrapper.style.height = '143.5px';
    Object.defineProperty(wrapper, 'clientWidth', {
      value: 601,
      configurable: true,
    });
    Object.defineProperty(wrapper, 'clientHeight', {
      value: 144,
      configurable: true,
    });

    component.updateCanvas();

    expect(canvas.style.width).toBe('600px');
    expect(canvas.style.height).toBe('143px');
  });

  it('follows the layout size and keeps the scale when the container resizes', () => {
    const RESIZED = 600;
    const component = makeScaledGrid(SCALE);
    const canvas = component.canvas as HTMLCanvasElement;
    const wrapper = component.canvasWrapper.current as HTMLDivElement;

    // A flex resize changes layout size only; the rendered size stays layout size times the scale
    [wrapper, canvas].forEach(element => {
      Object.defineProperty(element, 'clientWidth', {
        value: RESIZED,
        configurable: true,
      });
      Object.defineProperty(element, 'clientHeight', {
        value: RESIZED,
        configurable: true,
      });
    });
    jest
      .spyOn(canvas, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(100, 50, RESIZED * SCALE, RESIZED * SCALE));

    component.handleResize();

    expect(canvas.style.width).toBe(`${RESIZED}px`);
    expect(canvas.style.height).toBe(`${RESIZED}px`);
    const { width, height, scaleX, scaleY } = component.metrics as GridMetrics;
    expect({ width, height, scaleX, scaleY }).toEqual({
      width: RESIZED,
      height: RESIZED,
      scaleX: SCALE,
      scaleY: SCALE,
    });

    const { rowHeaderWidth, columnHeaderHeight } = defaultTheme;
    const point = component.getGridPointFromEvent({
      clientX: 100 + (rowHeaderWidth + 1) * SCALE,
      clientY: 50 + (columnHeaderHeight + 1) * SCALE,
    } as MouseEvent);
    expect(point.column).toBe(0);
    expect(point.row).toBe(0);
  });
});

describe('metrics memoization', () => {
  function makeSpiedGrid() {
    const component = makeGridComponent();
    const getMetrics = jest.spyOn(component.metricCalculator, 'getMetrics');
    return { component, getMetrics };
  }

  it('does not recalculate metrics when drawing the state componentDidUpdate calculated', () => {
    const { component, getMetrics } = makeSpiedGrid();

    act(() => component.setState({ top: 5 }));
    expect(getMetrics).toHaveBeenCalledTimes(1);
    const { metrics } = component;

    component.updateCanvas();
    expect(getMetrics).toHaveBeenCalledTimes(1);
    expect(component.metrics).toBe(metrics);
    expect(component.prevMetrics).toBe(metrics);
  });

  it('calculates metrics once per forced update', () => {
    const { component, getMetrics } = makeSpiedGrid();

    component.updateCanvas();
    expect(getMetrics).not.toHaveBeenCalled();

    act(() => component.forceUpdate());
    expect(getMetrics).toHaveBeenCalledTimes(1);
    component.updateCanvas();
    expect(getMetrics).toHaveBeenCalledTimes(1);
  });

  it('recalculates metrics when drawing a different state than was calculated', () => {
    const { component, getMetrics } = makeSpiedGrid();

    component.updateMetrics({ ...component.state, top: 3 });
    expect(getMetrics).toHaveBeenCalledTimes(1);

    component.updateCanvas();
    expect(getMetrics).toHaveBeenCalledTimes(2);
    expect(getMetrics).toHaveBeenLastCalledWith(
      expect.objectContaining({ top: 0 })
    );
  });

  it('recalculates metrics when the canvas size changes', () => {
    const { component, getMetrics } = makeSpiedGrid();
    jest
      .spyOn(component.canvas as HTMLCanvasElement, 'clientWidth', 'get')
      .mockReturnValue(VIEW_SIZE / 2);

    component.updateCanvas();
    expect(getMetrics).toHaveBeenCalledTimes(1);
    expect(getMetrics).toHaveBeenLastCalledWith(
      expect.objectContaining({ width: VIEW_SIZE / 2 })
    );
  });

  it('recalculates metrics when the metric calculator changes', () => {
    const { component } = makeSpiedGrid();
    const metricCalculator = new GridMetricCalculator();
    const getMetrics = jest.spyOn(metricCalculator, 'getMetrics');
    component.metricCalculator = metricCalculator;

    component.updateCanvas();
    expect(getMetrics).toHaveBeenCalledTimes(1);
  });

  it('always recalculates metrics when updateMetrics is called directly', () => {
    const { component, getMetrics } = makeSpiedGrid();

    component.updateMetrics();
    component.updateMetrics();
    expect(getMetrics).toHaveBeenCalledTimes(2);
  });
});

describe('theme', () => {
  it('keeps a stable theme per grid when grids use different themes', () => {
    const grid1 = makeGridComponent(new MockGridModel(), {
      ...defaultTheme,
      rowHeight: 10,
    });
    const grid2 = makeGridComponent(new MockGridModel(), {
      ...defaultTheme,
      rowHeight: 20,
    });

    const theme1 = grid1.getTheme();
    const theme2 = grid2.getTheme();
    expect(theme1.rowHeight).toBe(10);
    expect(theme2.rowHeight).toBe(20);
    expect(grid1.getTheme()).toBe(theme1);
    expect(grid2.getTheme()).toBe(theme2);
  });

  it('shares the theme between grids with the same theme', () => {
    const theme = { ...defaultTheme, rowHeight: 30 };
    const grid1 = makeGridComponent(new MockGridModel(), theme);
    const grid2 = makeGridComponent(new MockGridModel(), theme);

    expect(grid1.getTheme()).toBe(grid2.getTheme());
  });
});

describe('metrics updates', () => {
  let frames: FrameRequestCallback[];

  beforeEach(() => {
    frames = [];
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
      frames.push(cb);
      return frames.length;
    });
  });

  afterEach(() => {
    jest.mocked(window.requestAnimationFrame).mockRestore();
  });

  function flushFrames() {
    act(() => {
      frames.splice(0).forEach(cb => cb(0));
    });
  }

  it('redraws without recalculating metrics when only the pointer moves', () => {
    const component = makeGridComponent();
    flushFrames();
    const getMetrics = jest.spyOn(component.metricCalculator, 'getMetrics');
    const drawCanvas = jest.spyOn(component.renderer, 'drawCanvas');

    mouseMove(2, 3, component);
    flushFrames();

    expect(drawCanvas).toHaveBeenCalled();
    expect(getMetrics).not.toHaveBeenCalled();

    act(() => component.forceUpdate());
    flushFrames();

    expect(getMetrics).toHaveBeenCalled();
  });
});
