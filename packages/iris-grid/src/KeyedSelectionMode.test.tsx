import React from 'react';
import { act, render } from '@testing-library/react';
import {
  type GetModel,
  Grid,
  GridRange,
  MockGridModel,
  type Selection,
  type SelectionMode,
} from '@deephaven/grid';
import { type GetKeyedModel, KeyedSelection } from './KeyedSelection';

/** A model keyed on its first column, where each row's key is its index. */
class MockKeyedGridModel extends MockGridModel {
  readonly selectionKeyColumnIndices = [0];

  readonly hasUniqueSelectionKeys = true;

  viewport = { top: 0, bottom: 99 };

  /** Rows from this index on have not loaded. */
  loadedRowCount = Infinity;

  nullKeyRow: number | null = null;

  valueForCell(_column: number, row: number): number | null | undefined {
    if (row >= this.loadedRowCount) return undefined;
    return row === this.nullKeyRow ? null : row;
  }

  // eslint-disable-next-line class-methods-use-this
  isKeyableRow(): boolean {
    return true;
  }
}

const createEmptySelection = (getModel: GetModel): Selection =>
  KeyedSelection.empty(getModel as unknown as GetKeyedModel);

function makeGrid(selectionMode: SelectionMode): Grid {
  const ref = React.createRef<Grid>();
  const model = new MockKeyedGridModel({ rowCount: 100 });
  render(
    <Grid
      ref={ref}
      model={model}
      selectionMode={selectionMode}
      createEmptySelection={createEmptySelection}
    />
  );
  // Keyboard movement and setFocusRow need the metrics from a previous draw
  act(() => ref.current?.forceUpdate());
  return ref.current!;
}

function click(
  grid: Grid,
  row: number,
  mode: 'replace' | 'add' | 'extend' = 'replace'
): void {
  act(() => {
    grid.handleMouseSelectStart({ column: 1, row }, mode);
    grid.handleMouseSelectEnd();
  });
}

function getSelectedRows(grid: Grid): number[] {
  const selection = grid.getSelection();
  return Array.from({ length: 100 }, (_, row) => row).filter(row =>
    selection.isRowSelected(row)
  );
}

describe.each<{
  selectionMode: SelectionMode;
  added: number[];
  extended: number[];
  focused: number[];
}>([
  {
    selectionMode: 'multiple',
    added: [3, 6],
    extended: [3, 4, 5, 6],
    focused: [20],
  },
  { selectionMode: 'single', added: [6], extended: [6], focused: [20] },
  { selectionMode: 'none', added: [], extended: [], focused: [] },
])(
  'keyed selection with selection mode $selectionMode',
  ({ selectionMode, added, extended, focused }) => {
    it('limits ctrl and shift clicks', () => {
      const grid = makeGrid(selectionMode);
      click(grid, 3);
      click(grid, 6, 'add');
      expect(getSelectedRows(grid)).toEqual(added);

      click(grid, 3);
      click(grid, 6, 'extend');
      expect(getSelectedRows(grid)).toEqual(extended);
    });

    it('limits select all', () => {
      const grid = makeGrid(selectionMode);
      act(() => grid.selectAll());
      expect(getSelectedRows(grid)).toHaveLength(
        selectionMode === 'multiple' ? 100 : 0
      );
    });

    it('goes to a row', () => {
      const grid = makeGrid(selectionMode);
      act(() => grid.setFocusRow(20));
      expect(getSelectedRows(grid)).toEqual(focused);
      expect(grid.getSelection().cursorRow).toBe(20);
    });

    it('moves the cursor down with Enter from a programmatic selection', () => {
      const grid = makeGrid(selectionMode);
      act(() => grid.setSelectedRanges([new GridRange(null, 2, null, 4)]));
      act(() =>
        grid.handleKeyAdvanceCursor(GridRange.SELECTION_DIRECTION.DOWN)
      );
      expect(grid.getSelection().cursorRow).toBe(3);
      expect(getSelectedRows(grid)).toEqual(
        selectionMode === 'single' ? [3] : [2, 3, 4]
      );
    });
  }
);

describe.each(['single', 'multiple'] as const)(
  'go to a row that has not loaded with selection mode %s',
  selectionMode => {
    it('waits for its key instead of selecting the null key', () => {
      const model = new MockKeyedGridModel({ rowCount: 100 });
      model.viewport = { top: 0, bottom: 19 };
      model.loadedRowCount = 50;
      model.nullKeyRow = 2;
      const ref = React.createRef<Grid>();
      render(
        <Grid
          ref={ref}
          model={model}
          selectionMode={selectionMode}
          createEmptySelection={createEmptySelection}
        />
      );
      const grid = ref.current!;
      act(() => grid.forceUpdate());
      act(() => grid.setFocusRow(80));

      const selection = grid.getSelection() as KeyedSelection;
      expect(selection.isRowSelected(2)).toBe(false);
      expect(selection.pendingRanges).toHaveLength(1);
    });
  }
);
