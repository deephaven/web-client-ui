import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import {
  type GetModel,
  Grid,
  MockGridModel,
  type Selection,
} from '@deephaven/grid';
import { type GetKeyedModel, KeyedSelection } from './KeyedSelection';

const LAST_VISIBLE_ROW = 19;

const LAST_LOADED_ROW = 49;

/**
 * A model keyed on its first column, where each row's key is its index and
 * row 2 has a null key. Like a table, it only has values for the rows in and
 * around its viewport.
 */
class MockKeyedGridModel extends MockGridModel {
  readonly selectionKeyColumnIndices = [0];

  readonly hasUniqueSelectionKeys = true;

  readonly viewport = { top: 0, bottom: LAST_VISIBLE_ROW };

  // eslint-disable-next-line class-methods-use-this
  valueForCell(_column: number, row: number): number | null | undefined {
    if (row > LAST_LOADED_ROW) return undefined;
    return row === 2 ? null : row;
  }

  // eslint-disable-next-line class-methods-use-this
  isKeyableRow(): boolean {
    return true;
  }
}

const createEmptySelection = (getModel: GetModel): Selection =>
  KeyedSelection.empty(getModel as unknown as GetKeyedModel);

function makeGrid(autoSelectRow = false): Grid {
  const ref = React.createRef<Grid>();
  const model = new MockKeyedGridModel({ rowCount: 100 });
  render(
    <Grid
      ref={ref}
      model={model}
      theme={{ autoSelectRow }}
      createEmptySelection={createEmptySelection}
    />
  );
  // Keyboard movement and setFocusRow need the metrics from a previous draw
  act(() => ref.current?.forceUpdate());
  return ref.current!;
}

function click(grid: Grid, row: number): void {
  act(() => {
    grid.handleMouseSelectStart({ column: 1, row }, 'replace');
    grid.handleMouseSelectEnd();
  });
}

function getSelection(grid: Grid): KeyedSelection {
  return grid.getSelection() as KeyedSelection;
}

function getSelectedRows(grid: Grid): number[] {
  const selection = grid.getSelection();
  return Array.from({ length: 100 }, (_, row) => row).filter(row =>
    selection.isRowSelected(row)
  );
}

describe.each([false, true])('autoSelectRow %s', autoSelectRow => {
  it('keeps the clicked cell when Ctrl+clicking a row that has not loaded', () => {
    const grid = makeGrid(autoSelectRow);
    click(grid, 3);
    act(() => {
      grid.handleMouseSelectStart({ column: 4, row: 60 }, 'add');
    });
    expect(getSelection(grid).cursorColumn).toBe(4);
    act(() => {
      grid.handleMouseSelectEnd();
    });

    const selection = getSelection(grid);
    expect(selection.cursorRow).toBe(60);
    expect(selection.cursorColumn).toBe(4);
    expect([...selection.selectedKeys]).toEqual([JSON.stringify([3])]);
    expect(selection.pendingRanges.map(r => [r.startRow, r.endRow])).toEqual([
      [60, 60],
    ]);
  });

  it('waits for the key of a row that has not loaded with Ctrl+End', () => {
    const grid = makeGrid(autoSelectRow);
    click(grid, 3);
    act(() => {
      fireEvent.keyDown(grid.canvas!, { key: 'End', ctrlKey: true });
    });

    const selection = getSelection(grid);
    expect(selection.cursorRow).toBe(99);
    expect(selection.cursorColumn).toBe(1);
    expect(selection.selectedKeys.size).toBe(0);
    expect(selection.pendingRanges.map(r => [r.startRow, r.endRow])).toEqual([
      [99, 99],
    ]);
    // The row with a null key is not selected in its place
    expect(getSelectedRows(grid)).toEqual([]);
  });

  it('selects a row that has loaded below the viewport without waiting', () => {
    const grid = makeGrid(autoSelectRow);
    click(grid, LAST_VISIBLE_ROW);
    act(() => {
      fireEvent.keyDown(grid.canvas!, { key: 'ArrowDown' });
    });

    const selection = getSelection(grid);
    expect(selection.pendingRanges).toEqual([]);
    expect(getSelectedRows(grid)).toEqual([LAST_VISIBLE_ROW + 1]);
    expect(selection.cursorRow).toBe(LAST_VISIBLE_ROW + 1);
    expect(selection.cursorColumn).toBe(1);
  });
});

describe('go to row', () => {
  it('selects a row that has loaded below the viewport without waiting', () => {
    const grid = makeGrid();
    act(() => grid.setFocusRow(30));
    expect(getSelection(grid).pendingRanges).toEqual([]);
    expect(getSelectedRows(grid)).toEqual([30]);
  });

  it('waits for the key of a row that has not loaded', () => {
    const grid = makeGrid();
    act(() => grid.setFocusRow(80));
    const selection = getSelection(grid);
    expect(selection.selectedKeys.size).toBe(0);
    expect(selection.pendingRanges.map(r => [r.startRow, r.endRow])).toEqual([
      [80, 80],
    ]);
  });
});
