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
