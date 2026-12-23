import { type GridMetrics } from '@deephaven/grid';
import { TestUtils } from '@deephaven/test-utils';
import type IrisGridModel from './IrisGridModel';
import { type IrisGridRenderState } from './IrisGridRenderer';
import IrisGridTextCellRenderer from './IrisGridTextCellRenderer';
import type { IrisGridThemeType } from './IrisGridTheme';

function makeState(type: string, value: unknown): IrisGridRenderState {
  return TestUtils.createMockProxy<IrisGridRenderState>({
    metrics: TestUtils.createMockProxy<GridMetrics>({
      modelColumns: new Map([[0, 0]]),
      modelRows: new Map([[0, 0]]),
    }),
    model: TestUtils.createMockProxy<IrisGridModel>({
      columns: [{ type }] as IrisGridModel['columns'],
      valueForCell: jest.fn(() => value),
    }),
    theme: TestUtils.createMockProxy<IrisGridThemeType>({ font: '12px font' }),
  });
}

describe('drawTotalsCellContent', () => {
  function drawTotalsCell(columnWidth: number): jest.Mock {
    const fillText = jest.fn();
    const context = {
      fillText,
      fillStyle: '',
      font: '12px font',
      textAlign: 'left',
      measureText: jest.fn(
        (text: string) => ({ width: text.length * 10 }) as TextMetrics
      ),
    } as unknown as CanvasRenderingContext2D;
    const state = TestUtils.createMockProxy<IrisGridRenderState>({
      metrics: TestUtils.createMockProxy<GridMetrics>({
        firstColumn: 0,
        allColumnXs: new Map([[0, 0]]),
        allColumnWidths: new Map([[0, columnWidth]]),
        allRowYs: new Map([[0, 0]]),
        allRowHeights: new Map([[0, 20]]),
        modelColumns: new Map([[0, 0]]),
        modelRows: new Map([[0, 0]]),
        fontWidthsLower: new Map(),
        fontWidthsUpper: new Map(),
      }),
      model: TestUtils.createMockProxy<IrisGridModel>({
        columns: [{ type: 'int' }] as IrisGridModel['columns'],
        hasExpandableRows: false,
        textAlignForCell: jest.fn(() => 'right' as const),
        textForCell: jest.fn(() => '123'),
        truncationCharForCell: jest.fn(() => undefined),
        colorForCell: jest.fn(() => 'value-color'),
        valueForCell: jest.fn(() => 123),
      }),
      theme: TestUtils.createMockProxy<IrisGridThemeType>({
        font: '12px font',
        cellHorizontalPadding: 5,
        nullStringColor: 'label-color',
        textColor: 'text-color',
        treeDepthIndent: 0,
        treeHorizontalPadding: 0,
      }),
    });
    new IrisGridTextCellRenderer().drawTotalsCellContent(context, state, 0, 0, [
      'Sum',
      'Σ',
    ]);
    return fillText;
  }

  it('draws the full label at the left and the value with its alignment', () => {
    const fillText = drawTotalsCell(100);
    expect(fillText).toHaveBeenCalledWith('Sum', 5, 10);
    expect(fillText).toHaveBeenCalledWith('123', 95, 10);
  });

  it('falls back to the symbol before truncating the value', () => {
    // Too narrow for "Sum", the gap and "123", but not for "Σ"
    const fillText = drawTotalsCell(60);
    expect(fillText).toHaveBeenCalledWith('Σ', 5, 10);
    expect(fillText).toHaveBeenCalledWith('123', 55, 10);
  });

  it('keeps the symbol and truncates the value when neither fits', () => {
    const fillText = drawTotalsCell(40);
    expect(fillText).toHaveBeenCalledWith('Σ', 5, 10);
    expect(fillText).toHaveBeenCalledTimes(2);
    expect(fillText.mock.calls[1][0]).not.toBe('123');
  });
});

describe('getCellFont', () => {
  it.each([null, ''])('draws %p strings in italics', value => {
    expect(
      new IrisGridTextCellRenderer().getCellFont(
        makeState('java.lang.String', value),
        0,
        0
      )
    ).toBe('italic 12px font');
  });

  it.each([
    ['java.lang.String', 'text'],
    ['int', null],
  ])('draws a %s %p in the theme font', (type, value) => {
    expect(
      new IrisGridTextCellRenderer().getCellFont(makeState(type, value), 0, 0)
    ).toBe('12px font');
  });
});
