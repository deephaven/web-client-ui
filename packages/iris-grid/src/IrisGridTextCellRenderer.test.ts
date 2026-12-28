import { type GridMetrics, GridUtils } from '@deephaven/grid';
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

describe('totals cells with labels', () => {
  const LINK = 'https://a.co';

  function makeContext(): CanvasRenderingContext2D {
    return {
      fillText: jest.fn(),
      fillRect: jest.fn(),
      save: jest.fn(),
      restore: jest.fn(),
      beginPath: jest.fn(),
      rect: jest.fn(),
      clip: jest.fn(),
      fillStyle: '',
      font: '12px font',
      textAlign: 'left',
      textBaseline: 'middle',
      lineCap: 'butt',
      measureText: jest.fn(
        (text: string) =>
          ({
            width: text.length * 10,
            actualBoundingBoxAscent: 4,
            actualBoundingBoxDescent: 2,
          }) as TextMetrics
      ),
    } as unknown as CanvasRenderingContext2D;
  }

  function makeTotalsState(
    context: CanvasRenderingContext2D,
    columnWidth: number,
    {
      text = '123',
      type = 'int',
      textAlign = 'right' as CanvasTextAlign,
      mouse = null as [number, number] | null,
    } = {}
  ): IrisGridRenderState {
    return TestUtils.createMockProxy<IrisGridRenderState>({
      context,
      mouseX: mouse?.[0] ?? null,
      mouseY: mouse?.[1] ?? null,
      metrics: TestUtils.createMockProxy<GridMetrics>({
        gridX: 0,
        gridY: 0,
        firstColumn: 0,
        allColumnXs: new Map([[0, 0]]),
        allColumnWidths: new Map([[0, columnWidth]]),
        allRowYs: new Map([[0, 0]]),
        allRowHeights: new Map([[0, 20]]),
        visibleColumnXs: new Map([[0, 0]]),
        visibleColumnWidths: new Map([[0, columnWidth]]),
        visibleRowYs: new Map([[0, 0]]),
        visibleRowHeights: new Map([[0, 20]]),
        modelColumns: new Map([[0, 0]]),
        modelRows: new Map([[0, 0]]),
        fontWidthsLower: new Map(),
        fontWidthsUpper: new Map(),
      }),
      model: TestUtils.createMockProxy<IrisGridModel>({
        columns: [{ type }] as IrisGridModel['columns'],
        hasExpandableRows: false,
        textAlignForCell: jest.fn(() => textAlign),
        textForCell: jest.fn(() => text),
        truncationCharForCell: jest.fn(() => undefined),
        colorForCell: jest.fn(() => 'value-color'),
        valueForCell: jest.fn(() => text),
        totalsLabelsForCell: jest.fn(() => ['Sum', 'Σ']),
        tokensForCell: jest.fn(() =>
          text.startsWith(LINK)
            ? [{ type: 'url', value: LINK, href: LINK, start: 0, end: 12 }]
            : []
        ),
      }),
      theme: TestUtils.createMockProxy<IrisGridThemeType>({
        font: '12px font',
        cellHorizontalPadding: 5,
        nullStringColor: 'label-color',
        textColor: 'text-color',
        hyperlinkColor: 'link-color',
        treeDepthIndent: 0,
        treeHorizontalPadding: 0,
        iconSize: 16,
      }),
    });
  }

  function drawTotalsCell(
    columnWidth: number,
    options?: Parameters<typeof makeTotalsState>[2]
  ): CanvasRenderingContext2D {
    const context = makeContext();
    new IrisGridTextCellRenderer().drawTotalsCellContent(
      context,
      makeTotalsState(context, columnWidth, options),
      0,
      0,
      ['Sum', 'Σ']
    );
    return context;
  }

  it('draws the full label at the left and the value with its alignment', () => {
    const { fillText } = drawTotalsCell(100);
    expect(fillText).toHaveBeenCalledWith('Sum', 5, 10);
    expect(fillText).toHaveBeenCalledWith('123', 95, 10);
  });

  it('falls back to the symbol before truncating the value', () => {
    // Too narrow for "Sum", the gap and "123", but not for "Σ"
    const { fillText } = drawTotalsCell(60);
    expect(fillText).toHaveBeenCalledWith('Σ', 5, 10);
    expect(fillText).toHaveBeenCalledWith('123', 55, 10);
  });

  it('keeps the symbol and truncates the value when neither fits', () => {
    const { fillText } = drawTotalsCell(40);
    expect(fillText).toHaveBeenCalledWith('Σ', 5, 10);
    expect(fillText).toHaveBeenCalledTimes(2);
    expect(jest.mocked(fillText).mock.calls[1][0]).not.toBe('123');
  });

  it('draws no value when even its truncation character would overlap the label', () => {
    // 1px is left beside "Σ", narrower than the 10px truncation character
    const { fillText } = drawTotalsCell(26);
    expect(fillText).toHaveBeenCalledWith('Σ', 5, 10);
    expect(fillText).toHaveBeenCalledTimes(1);
  });

  it('clips the label and value to the cell', () => {
    const context = drawTotalsCell(10);
    expect(context.rect).toHaveBeenCalledWith(0, 0, 10, 20);
    expect(context.clip).toHaveBeenCalled();
    expect(context.restore).toHaveBeenCalled();
  });

  it('draws links in the value beside the label', () => {
    const { fillText, fillRect } = drawTotalsCell(200, {
      text: LINK,
      type: 'java.lang.String',
      textAlign: 'left',
    });
    expect(fillText).toHaveBeenCalledWith(LINK, 40, 10);
    expect(fillRect).toHaveBeenCalledWith(40, 12, 120, 1);
  });

  it('places link hit boxes beside the label', () => {
    const context = makeContext();
    const [box] = new IrisGridTextCellRenderer().getTokenBoxesForVisibleCell(
      0,
      0,
      makeTotalsState(context, 200, {
        text: LINK,
        type: 'java.lang.String',
        textAlign: 'left',
      })
    );
    expect(box).toEqual(expect.objectContaining({ x1: 40, x2: 160 }));
  });

  it('shows the overflow button for a value truncated to fit beside its label', () => {
    const context = makeContext();
    // "abcdefgh" fits the cell, but not beside "Σ"
    const state = makeTotalsState(context, 100, {
      text: 'abcdefgh',
      type: 'java.lang.String',
      textAlign: 'left',
      mouse: [50, 10],
    });
    jest.spyOn(GridUtils, 'getCellInfoFromXY').mockReturnValue({
      row: 0,
      column: 0,
      modelRow: 0,
      modelColumn: 0,
    } as ReturnType<typeof GridUtils.getCellInfoFromXY>);
    expect(
      new IrisGridTextCellRenderer().shouldRenderOverflowButton(state)
    ).toBe(true);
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
