import type Grid from '../Grid';
import { type GridMouseEvent } from '../GridMouseHandler';
import type { GridPoint } from '../GridUtils';
import { type SelectionMode } from '../Selection';
import MockGridModel from '../MockGridModel';
import GridTokenMouseHandler from './GridTokenMouseHandler';

const gridPoint = { column: 2, row: 3, x: 10, y: 10 } as GridPoint;

function makeGrid(selectionMode: SelectionMode): Grid {
  return {
    props: { model: new MockGridModel(), selectionMode },
    clearSelectedRanges: jest.fn(),
    focus: jest.fn(),
    handleKeySelectAt: jest.fn(),
  } as unknown as Grid;
}

function holdLink(grid: Grid): void {
  const handler = new GridTokenMouseHandler();
  jest.spyOn(handler, 'isHoveringLink').mockReturnValue(true);
  handler.onDown(
    gridPoint,
    grid,
    new MouseEvent('mousedown') as GridMouseEvent
  );
  jest.runAllTimers();
}

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('holding a link', () => {
  it.each(['multiple', 'single'] as const)(
    'replaces the selection with %s selection',
    selectionMode => {
      const grid = makeGrid(selectionMode);
      holdLink(grid);
      expect(grid.clearSelectedRanges).toHaveBeenCalled();
      expect(grid.handleKeySelectAt).toHaveBeenCalledWith(
        { column: 2, row: 3 },
        'replace'
      );
    }
  );

  it('does not clear the selection with selection mode none', () => {
    const grid = makeGrid('none');
    holdLink(grid);
    expect(grid.clearSelectedRanges).not.toHaveBeenCalled();
    expect(grid.handleKeySelectAt).toHaveBeenCalledWith(
      { column: 2, row: 3 },
      'replace'
    );
  });
});
