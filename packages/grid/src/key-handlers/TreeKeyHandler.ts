/* eslint class-methods-use-this: "off" */
import { isExpandableGridModel } from '../ExpandableGridModel';
import type Grid from '../Grid';
import type GridRange from '../GridRange';
import type { GridRangeIndex } from '../GridRange';
import { isRangedSelection } from '../RangedSelection';
import KeyHandler from '../KeyHandler';

class TreeKeyHandler extends KeyHandler {
  onDown(event: KeyboardEvent, grid: Grid): boolean {
    switch (event.key) {
      case 'Enter':
      case ' ': {
        return this.handleExpandKey(event, grid);
      }
      default:
        break;
    }
    return false;
  }

  /**
   * Gets the cell the expand key applies to: the only selected cell, or the
   * cursor when the selection mode stops the user from selecting.
   * @param grid The grid
   * @returns The cell, or null if the key does not apply to one cell
   */
  getTargetCell(grid: Grid): {
    column: GridRangeIndex;
    row: GridRangeIndex;
  } | null {
    const { selection } = grid.state;
    const { selectionMode, theme } = grid.props;
    if (selectionMode === 'none') {
      // A selected row has no column, so the key works from any column of the row
      const column =
        theme.autoSelectRow === true ? null : selection.cursorColumn;
      return { column, row: selection.cursorRow };
    }
    if (!isRangedSelection(selection)) return null;
    const ranges = selection.toRanges();
    if (ranges.length !== 1) return null;
    const range = ranges[0] as GridRange;
    if (
      range.startRow !== range.endRow ||
      range.startColumn !== range.endColumn
    ) {
      return null;
    }
    return { column: range.startColumn, row: range.startRow };
  }

  handleExpandKey(event: KeyboardEvent, grid: Grid): boolean {
    // Keyed tables have no expandable rows; ignore the shortcut rather than throwing.
    if (!isRangedSelection(grid.state.selection)) return false;
    const cell = this.getTargetCell(grid);
    if (cell == null || cell.row == null) return false;
    if (!grid.metrics) throw new Error('grid.metrics not set');
    const { model } = grid.props;
    const { row, column } = cell;
    const modelRow = grid.getModelRow(row);
    if (
      (column === 0 || column == null) &&
      isExpandableGridModel(model) &&
      model.isRowExpandable(modelRow)
    ) {
      grid.toggleRowExpanded(row);
      return true;
    }
    return false;
  }
}

export default TreeKeyHandler;
