import React, { useRef } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import dh from '@deephaven/jsapi-shim';
import {
  DateUtils,
  type Settings,
  type SortDescriptor,
} from '@deephaven/jsapi-utils';
import { TestUtils } from '@deephaven/test-utils';
import { type TypeValue } from '@deephaven/filters';
import {
  type ExpandableColumnGridModel,
  GridRange,
  isExpandableColumnGridModel,
  RangedSelection,
} from '@deephaven/grid';
import type { dh as DhType } from '@deephaven/jsapi-types';
import IrisGrid from './IrisGrid';
import AggregationOperation from './sidebar/aggregations/AggregationOperation';
import { IrisGridMetricCalculator } from './IrisGridMetricCalculator';
import IrisGridTestUtils from './IrisGridTestUtils';
import IrisGridUtils from './IrisGridUtils';
import type IrisGridProxyModel from './IrisGridProxyModel';
import { isPartitionedGridModel } from './PartitionedGridModel';
import {
  type AdvancedFilterOptions,
  type ReadonlyQuickFilterMap,
} from './CommonTypes';

jest.mock('@deephaven/grid', () => ({
  ...jest.requireActual('@deephaven/grid'),
  isExpandableColumnGridModel: jest.fn(),
}));

jest.mock('./PartitionedGridModel', () => ({
  ...jest.requireActual('./PartitionedGridModel'),
  isPartitionedGridModel: jest.fn(() => false),
}));

const { asMock } = TestUtils;

const VIEW_SIZE = 500;

const DEFAULT_SETTINGS: Settings = {
  timeZone: 'America/New_York',
  defaultDateTimeFormat: DateUtils.FULL_DATE_FORMAT,
  showTimeZone: false,
  showTSeparator: true,
  formatter: [],
  truncateNumbersWithPound: false,
};

const irisGridTestUtils = new IrisGridTestUtils(dh);

jest
  .spyOn(Element.prototype, 'getBoundingClientRect')
  .mockReturnValue(new DOMRect(0, 0, VIEW_SIZE, VIEW_SIZE));

jest.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(VIEW_SIZE);

jest.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(VIEW_SIZE);

function makeComponent(
  model = irisGridTestUtils.makeModel(),
  settings = DEFAULT_SETTINGS,
  props = {}
) {
  let ref: React.RefObject<IrisGrid>;
  function IrisGridWithRef() {
    ref = useRef<IrisGrid>(null);
    // eslint-disable-next-line react/jsx-props-no-spreading
    return <IrisGrid model={model} settings={settings} ref={ref} {...props} />;
  }
  render(<IrisGridWithRef />);
  return ref!.current!;
}

function keyDown(
  key: string,
  component: IrisGrid,
  extraArgs?: Partial<KeyboardEventInit>
) {
  const args = { key, ...extraArgs };
  fireEvent.keyDown(component.grid!.canvas!, args);
}

it('renders without crashing', () => {
  makeComponent();
});

describe('canRollback', () => {
  it('returns true when lastLoadedConfig is set', () => {
    const component = makeComponent();
    component.lastLoadedConfig = {
      advancedFilters: new Map(),
      aggregationSettings: { aggregations: [], showOnTop: false },
      conditionalFormats: [],
      conditionalFormatEditIndex: null,
      conditionalFormatPreview: undefined,
      customColumns: [],
      quickFilters: new Map(),
      reverse: false,
      rollupConfig: undefined,
      searchFilter: undefined,
      selectDistinctColumns: [],
      sorts: [],
    };
    expect(component.canRollback()).toBe(true);
  });

  it('returns true when lastLoadedConfig is null but state is non-empty', () => {
    const component = makeComponent();
    component.lastLoadedConfig = null;
    // Mutate state directly to avoid re-render triggering IrisGridModelUpdater
    Object.assign(component.state, { reverse: true });
    expect(component.canRollback()).toBe(true);
  });

  it('returns false when lastLoadedConfig is null and state is empty', () => {
    const component = makeComponent();
    component.lastLoadedConfig = null;
    // Default state after makeComponent has empty config fields
    expect(component.canRollback()).toBe(false);
  });
});

describe('rollback', () => {
  it('restores all config fields from lastLoadedConfig and clears it', () => {
    const component = makeComponent();
    const config = {
      advancedFilters: new Map([[0, {} as never]]),
      aggregationSettings: { aggregations: [{} as never], showOnTop: true },
      conditionalFormats: [{} as never],
      conditionalFormatEditIndex: 2,
      conditionalFormatPreview: {} as never,
      customColumns: ['col=1'],
      quickFilters: new Map([[1, {} as never]]),
      reverse: true,
      rollupConfig: {
        columns: ['a'],
        showConstituents: true,
        showNonAggregatedColumns: true,
        includeDescriptions: true as const,
      },
      searchFilter: {} as never,
      selectDistinctColumns: ['col0'],
      sorts: [{} as never],
    };
    component.lastLoadedConfig = config;
    // Mock setState to skip re-render so unsafe field values (e.g. reverse: true) don't crash
    const setStateSpy = jest
      .spyOn(component, 'setState')
      .mockImplementation(() => undefined);
    component.rollback();
    expect(component.lastLoadedConfig).toBeNull();
    expect(setStateSpy).toHaveBeenCalledWith({
      advancedFilters: config.advancedFilters,
      aggregationSettings: config.aggregationSettings,
      conditionalFormats: config.conditionalFormats,
      conditionalFormatEditIndex: config.conditionalFormatEditIndex,
      conditionalFormatPreview: config.conditionalFormatPreview,
      customColumns: config.customColumns,
      quickFilters: config.quickFilters,
      reverse: config.reverse,
      rollupConfig: config.rollupConfig,
      searchFilter: config.searchFilter,
      selectDistinctColumns: config.selectDistinctColumns,
      sorts: config.sorts,
    });
  });

  it('resets all config fields to defaults when lastLoadedConfig is null', () => {
    const component = makeComponent();
    component.lastLoadedConfig = null;
    const setStateSpy = jest
      .spyOn(component, 'setState')
      .mockImplementation(() => undefined);
    component.rollback();
    expect(setStateSpy).toHaveBeenCalledWith({
      advancedFilters: new Map(),
      aggregationSettings: {
        aggregations: [],
        showOnTop: false,
        compactLayout: false,
        labelStyle: 'full',
      },
      conditionalFormats: [],
      conditionalFormatEditIndex: null,
      conditionalFormatPreview: undefined,
      customColumns: [],
      quickFilters: new Map(),
      reverse: false,
      rollupConfig: undefined,
      selectDistinctColumns: [],
      sorts: [],
    });
  });
});

describe('handleUpdate', () => {
  it('saves state snapshot to lastLoadedConfig when config is non-empty', () => {
    const component = makeComponent();
    jest.spyOn(component, 'stopLoading').mockImplementation(() => undefined);
    jest
      .spyOn(component.grid!, 'forceUpdate')
      .mockImplementation(() => undefined);
    const fakeFormats = [{} as never];
    const fakePreview = {} as never;
    Object.assign(component.state, {
      conditionalFormats: fakeFormats,
      conditionalFormatEditIndex: 2,
      conditionalFormatPreview: fakePreview,
      customColumns: ['col=1'],
    });
    component.handleUpdate();
    expect(component.lastLoadedConfig).not.toBeNull();
    expect(component.lastLoadedConfig?.conditionalFormats).toBe(fakeFormats);
    expect(component.lastLoadedConfig?.conditionalFormatEditIndex).toBe(2);
    expect(component.lastLoadedConfig?.conditionalFormatPreview).toBe(
      fakePreview
    );
    expect(component.lastLoadedConfig?.customColumns).toEqual(['col=1']);
  });

  it('clears lastLoadedConfig when config is empty', () => {
    const component = makeComponent();
    jest.spyOn(component, 'stopLoading').mockImplementation(() => undefined);
    jest
      .spyOn(component.grid!, 'forceUpdate')
      .mockImplementation(() => undefined);
    // Seed a non-null config to verify it gets cleared
    component.lastLoadedConfig = {} as never;
    component.handleUpdate();
    expect(component.lastLoadedConfig).toBeNull();
  });
});

describe('totals configured on the model', () => {
  const COMPACT_TOTALS = {
    operationMap: { name_0: ['Count'] },
    operationOrder: ['Count'],
    showOnTop: false,
    compactLayout: true,
  } as never;

  function makeTotalsModel(totalsConfig: unknown) {
    const model = irisGridTestUtils.makeModel(
      irisGridTestUtils.makeTable({
        columns: irisGridTestUtils.makeColumns(3, 'name_'),
      })
    );
    jest
      .spyOn(model, 'totalsConfig', 'get')
      .mockReturnValue(totalsConfig as never);
    jest.spyOn(model, 'floatingBottomRowCount', 'get').mockReturnValue(1);
    return model;
  }

  it('hides the row footer for compact totals', () => {
    expect(makeComponent(makeTotalsModel(COMPACT_TOTALS)).getTheme()).toEqual(
      expect.objectContaining({ rowFooterWidth: 0 })
    );
    expect(
      makeComponent(makeTotalsModel({ compactLayout: false })).getTheme()
        .rowFooterWidth
    ).toBeGreaterThan(0);
  });

  it('measures columns again when compact totals change', () => {
    const model = makeTotalsModel(null);
    const component = makeComponent(model);
    jest.spyOn(component, 'stopLoading').mockImplementation(() => undefined);
    const reset = jest.spyOn(
      component.state.metricCalculator,
      'resetCalculatedColumnWidths'
    );

    jest.spyOn(model, 'totalsConfig', 'get').mockReturnValue(COMPACT_TOTALS);
    component.handleUpdate();
    expect(reset).toHaveBeenCalledTimes(1);

    component.handleUpdate();
    expect(reset).toHaveBeenCalledTimes(1);
  });
});

describe('changing compact totals', () => {
  it('applies the change without updating IrisGrid while rendering', async () => {
    const table = irisGridTestUtils.makeTable({
      columns: irisGridTestUtils.makeColumns(3, 'name_'),
    });
    // The mock viewport subscription can't be closed when the grid unmounts
    table.setViewport = jest.fn(
      () =>
        ({
          setViewport: jest.fn(),
          close: jest.fn(),
        }) as unknown as DhType.TableViewportSubscription
    );
    const totalsTable = irisGridTestUtils.makeTable();
    totalsTable.close = jest.fn();
    table.getTotalsTable = jest.fn(() =>
      Promise.resolve(totalsTable as unknown as DhType.TotalsTable)
    );
    const model = irisGridTestUtils.makeModel(table);
    const component = makeComponent(model);
    const aggregationSettings = {
      aggregations: [
        {
          operation: AggregationOperation.COUNT,
          selected: ['name_0'],
          invert: false,
        },
      ],
      showOnTop: false,
    };
    await act(async () => {
      component.setState({ aggregationSettings });
    });
    await act(async () => {
      await TestUtils.flushPromises();
    });
    expect(table.getTotalsTable).toHaveBeenCalledTimes(1);

    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    await act(async () => {
      component.setState({
        aggregationSettings: { ...aggregationSettings, compactLayout: true },
      });
    });

    expect(model.totalsConfig?.compactLayout).toBe(true);
    expect(table.getTotalsTable).toHaveBeenCalledTimes(1);
    expect(
      consoleError.mock.calls.some(([message]) =>
        String(message).includes(
          'Cannot update during an existing state transition'
        )
      )
    ).toBe(false);
    consoleError.mockRestore();
  });
});

it('handles ctrl+shift+e to clear filters', () => {
  const component = makeComponent();

  component.clearAllFilters = jest.fn();

  keyDown('e', component);
  keyDown('e', component, { ctrlKey: true });
  keyDown('e', component, { shiftKey: true });

  expect(component.clearAllFilters).not.toHaveBeenCalled();

  keyDown('e', component, { ctrlKey: true, shiftKey: true });

  expect(component.clearAllFilters).toHaveBeenCalled();
});

it('handles reverse key shortcut', () => {
  const component = makeComponent();

  component.reverse = jest.fn();

  keyDown('i', component);

  expect(component.reverse).not.toHaveBeenCalled();

  keyDown('i', component, { ctrlKey: true });

  expect(component.reverse).toHaveBeenCalled();
});

it('handles copy key handler', () => {
  const component = makeComponent();

  component.copySelection = jest.fn();

  keyDown('c', component);

  expect(component.copySelection).not.toHaveBeenCalled();

  keyDown('c', component, { ctrlKey: true });

  // No selection yet — handler should guard and not copy
  expect(component.copySelection).not.toHaveBeenCalled();

  act(() => {
    component.setState({
      gridSelection: new RangedSelection(
        [new GridRange(0, 0, 0, 0)],
        () => component.props.model
      ),
    });
  });

  keyDown('c', component, { ctrlKey: true });

  expect(component.copySelection).toHaveBeenCalled();
});

it('handles value: undefined in setFilterMap, clears column filter', () => {
  const component = makeComponent();
  component.requestQuickFiltersChange = jest.fn();
  act(() => {
    component.setState({
      quickFilters: new Map([[2, { text: 'any', filter: null }]]),
    });
  });
  component.setFilterMap(
    new Map([
      [
        '2',
        {
          columnType: IrisGridTestUtils.DEFAULT_TYPE,
          filterList: [
            {
              operator: 'eq',
              text: 'any',
              value: undefined,
              startColumnIndex: 0,
            },
          ],
        },
      ],
    ])
  );
  const quickFilters = jest.mocked(component.requestQuickFiltersChange).mock
    .calls[0][0];
  expect(quickFilters.has(2)).toBe(false);
});

it('handles value: null in setFilterMap', () => {
  const component = makeComponent();
  component.requestQuickFiltersChange = jest.fn();
  component.setFilterMap(
    new Map([
      [
        '2',
        {
          columnType: IrisGridTestUtils.DEFAULT_TYPE,
          filterList: [
            { operator: 'eq', text: 'null', value: null, startColumnIndex: 0 },
          ],
        },
      ],
    ])
  );
  const quickFilters = jest.mocked(component.requestQuickFiltersChange).mock
    .calls[0][0];
  expect(quickFilters.get(2)).toEqual({
    filter: expect.anything(),
    text: '=null',
  });
});

it('handles undefined operator, should default to eq', () => {
  const component = makeComponent();
  component.requestQuickFiltersChange = jest.fn();
  component.setFilterMap(
    new Map([
      [
        '2',
        {
          columnType: IrisGridTestUtils.DEFAULT_TYPE,
          filterList: [
            {
              operator: undefined as unknown as TypeValue,
              text: 'any',
              value: 'any',
              startColumnIndex: 0,
            },
          ],
        },
      ],
    ])
  );
  const quickFilters = jest.mocked(component.requestQuickFiltersChange).mock
    .calls[0][0];
  expect(quickFilters.get(2)).toEqual({
    filter: expect.anything(),
    text: 'any',
  });
});

it('should set gotoValueSelectedColumnName to empty string if no columns are given', () => {
  const component = makeComponent(
    irisGridTestUtils.makeModel(
      irisGridTestUtils.makeTable({
        columns: [],
      })
    )
  );

  expect(component.state.gotoValueSelectedColumnName).toEqual('');
});

describe('handleResizeColumn', () => {
  let irisGrid;
  let metricCalculator;

  beforeAll(() => {
    irisGrid = makeComponent(
      irisGridTestUtils.makeModel(
        irisGridTestUtils.makeTable({
          columns: irisGridTestUtils.makeColumns(1),
        })
      )
    );
    metricCalculator = irisGrid.state.metricCalculator;
  });

  it('should set column width to content width if undefined user width', async () => {
    const modelIndex = 0;
    const mockMetricCalculator = {
      ...metricCalculator,
      userColumnWidths: new Map(),
      setColumnWidth: jest.fn((column, size) => {
        mockMetricCalculator.userColumnWidths.set(column, size);
      }),
    };
    Object.assign(irisGrid.state.metricCalculator, mockMetricCalculator);
    const contentWidth =
      irisGrid.state.metrics.contentColumnWidths.get(modelIndex);
    expect(contentWidth).toBeDefined();

    act(() => irisGrid.handleResizeColumn(modelIndex));

    expect(mockMetricCalculator.userColumnWidths.get(modelIndex)).toEqual(
      contentWidth
    );
  });

  it('should reset user width & set calculated width to content width if column has defined user width', () => {
    const modelIndex = 0;
    const mockMetricCalculator = {
      ...metricCalculator,
      userColumnWidths: new Map([[modelIndex, 100]]),
      setCalculatedColumnWidth: jest.fn((column, size) => {
        mockMetricCalculator.calculatedColumnWidths.set(column, size);
      }),
      resetColumnWidth: jest.fn(() => {
        mockMetricCalculator.userColumnWidths.delete(modelIndex);
      }),
    };
    Object.assign(irisGrid.state.metricCalculator, mockMetricCalculator);
    const contentWidth =
      irisGrid.state.metrics.contentColumnWidths.get(modelIndex);
    expect(contentWidth).toBeDefined();

    act(() => irisGrid.handleResizeColumn(modelIndex));

    expect(
      mockMetricCalculator.userColumnWidths.get(modelIndex)
    ).toBeUndefined();
    expect(mockMetricCalculator.calculatedColumnWidths.get(modelIndex)).toEqual(
      contentWidth
    );
  });
});

describe('handleRollupChange', () => {
  it('un-hides hidden group-by columns by name', () => {
    const columns = irisGridTestUtils.makeColumns(3);
    const irisGrid = makeComponent(
      irisGridTestUtils.makeModel(irisGridTestUtils.makeTable({ columns }))
    );
    const { metricCalculator } = irisGrid.state;

    const groupByNames = [columns[1].name, columns[2].name];
    // Seed both group-by columns as hidden (width 0) so the selective
    // un-hide path actually fires.
    metricCalculator.userColumnWidthsByName.set(groupByNames[0], 0);
    metricCalculator.userColumnWidthsByName.set(groupByNames[1], 0);

    const resetColumnWidthByName = jest.spyOn(
      metricCalculator,
      'resetColumnWidthByName'
    );

    act(() => {
      irisGrid.handleRollupChange({
        columns: groupByNames,
        showConstituents: true,
        showNonAggregatedColumns: true,
      });
    });

    expect(resetColumnWidthByName).toHaveBeenCalledWith(groupByNames[0]);
    expect(resetColumnWidthByName).toHaveBeenCalledWith(groupByNames[1]);
    expect(irisGrid.state.rollupConfig?.columns).toEqual(groupByNames);
  });

  it('does not call resetColumnWidthByName when there are no group-by columns', () => {
    const irisGrid = makeComponent(
      irisGridTestUtils.makeModel(
        irisGridTestUtils.makeTable({
          columns: irisGridTestUtils.makeColumns(3),
        })
      )
    );
    const { metricCalculator } = irisGrid.state;
    const resetColumnWidthByName = jest.spyOn(
      metricCalculator,
      'resetColumnWidthByName'
    );

    act(() => {
      irisGrid.handleRollupChange({
        columns: [],
        showConstituents: true,
        showNonAggregatedColumns: true,
      });
    });

    expect(resetColumnWidthByName).not.toHaveBeenCalled();
  });

  it('un-hides a group-by column that is absent from the current (already rolled-up) model', () => {
    // Simulates editing an existing rollup where a newly-added group-by
    // column is not present in the current model (e.g. non-aggregated columns
    // are hidden), so a model-index lookup against this.props.model would
    // miss it. Resetting by name must still clear its hidden width.
    const columns = irisGridTestUtils.makeColumns(3);
    const model = irisGridTestUtils.makeModel(
      irisGridTestUtils.makeTable({ columns })
    );
    const irisGrid = makeComponent(model);
    const { metricCalculator } = irisGrid.state;

    // Simulate the column having been hidden previously (width 0 stored by name).
    const newGroupByName = 'NotInCurrentModel';
    metricCalculator.userColumnWidthsByName.set(newGroupByName, 0);

    // Spy AFTER seeding so the spy still calls through.
    jest.spyOn(model, 'getColumnIndexByName').mockReturnValue(undefined);

    act(() => {
      irisGrid.handleRollupChange({
        columns: [newGroupByName],
        showConstituents: false,
        showNonAggregatedColumns: false,
      });
    });

    expect(metricCalculator.userColumnWidthsByName.has(newGroupByName)).toBe(
      false
    );
  });

  it('preserves a non-zero user width on a group-by column', () => {
    // A user can manually resize a column before applying a rollup. That
    // width represents an explicit preference and must survive when the
    // column becomes a group-by; only hidden (width 0) group-by columns get
    // reset.
    const columns = irisGridTestUtils.makeColumns(3);
    const irisGrid = makeComponent(
      irisGridTestUtils.makeModel(irisGridTestUtils.makeTable({ columns }))
    );
    const { metricCalculator } = irisGrid.state;

    const groupByColumn = columns[1];
    const customWidth = 250;
    metricCalculator.userColumnWidthsByName.set(
      groupByColumn.name,
      customWidth
    );

    const resetColumnWidthByName = jest.spyOn(
      metricCalculator,
      'resetColumnWidthByName'
    );

    act(() => {
      irisGrid.handleRollupChange({
        columns: [groupByColumn.name],
        showConstituents: true,
        showNonAggregatedColumns: true,
      });
    });

    expect(resetColumnWidthByName).not.toHaveBeenCalled();
    expect(
      metricCalculator.userColumnWidthsByName.get(groupByColumn.name)
    ).toBe(customWidth);
  });

  it('un-hides only the hidden group-by columns when widths are mixed', () => {
    const columns = irisGridTestUtils.makeColumns(3);
    const irisGrid = makeComponent(
      irisGridTestUtils.makeModel(irisGridTestUtils.makeTable({ columns }))
    );
    const { metricCalculator } = irisGrid.state;

    const hiddenName = columns[1].name;
    const sizedName = columns[2].name;
    metricCalculator.userColumnWidthsByName.set(hiddenName, 0);
    metricCalculator.userColumnWidthsByName.set(sizedName, 250);

    const resetColumnWidthByName = jest.spyOn(
      metricCalculator,
      'resetColumnWidthByName'
    );

    act(() => {
      irisGrid.handleRollupChange({
        columns: [hiddenName, sizedName],
        showConstituents: true,
        showNonAggregatedColumns: true,
      });
    });

    expect(resetColumnWidthByName).toHaveBeenCalledTimes(1);
    expect(resetColumnWidthByName).toHaveBeenCalledWith(hiddenName);
    expect(metricCalculator.userColumnWidthsByName.get(sizedName)).toBe(250);
  });
});

// auto resize -> reset user width and set calculated width to content width
// manual resize -> set user width to content width
describe('handleResizeAllColumns', () => {
  let irisGrid;
  let metricCalculator;

  beforeAll(() => {
    irisGrid = makeComponent(
      irisGridTestUtils.makeModel(
        irisGridTestUtils.makeTable({
          columns: irisGridTestUtils.makeColumns(3),
        })
      )
    );
    metricCalculator = irisGrid.state.metricCalculator;
  });

  it('should auto resize all columns if all were manually sized', () => {
    const mockMetricCalculator = {
      ...metricCalculator,
      userColumnWidths: new Map([
        [0, 100],
        [1, 100],
        [2, 100],
      ]),
      setCalculatedColumnWidth: jest.fn((column, size) => {
        mockMetricCalculator.calculatedColumnWidths.set(column, size);
      }),
      resetColumnWidth: jest.fn(column => {
        mockMetricCalculator.userColumnWidths.delete(column);
      }),
    };
    Object.assign(irisGrid.state.metricCalculator, mockMetricCalculator);
    const contentWidths = irisGrid.state.metrics.contentColumnWidths;

    act(() => irisGrid.handleResizeAllColumns());

    expect(mockMetricCalculator.userColumnWidths.size).toEqual(0);

    contentWidths.forEach((contentWidth, modelIndex) => {
      expect(
        mockMetricCalculator.calculatedColumnWidths.get(modelIndex)
      ).toEqual(contentWidth);
    });
  });

  it('should manual resize all columns if not all were manually sized', () => {
    const mockMetricCalculator = {
      ...metricCalculator,
      userColumnWidths: new Map([
        [0, 100],
        [1, 100],
      ]),
      setColumnWidth: jest.fn((column, size) => {
        mockMetricCalculator.userColumnWidths.set(column, size);
      }),
      resetColumnWidth: jest.fn(column => {
        mockMetricCalculator.userColumnWidths.delete(column);
      }),
    };
    Object.assign(irisGrid.state.metricCalculator, mockMetricCalculator);
    const contentWidths = irisGrid.state.metrics.contentColumnWidths;

    act(() => irisGrid.handleResizeAllColumns());

    contentWidths.forEach((contentWidth, modelIndex) => {
      expect(mockMetricCalculator.userColumnWidths.get(modelIndex)).toEqual(
        contentWidth
      );
    });
  });

  describe('rebuildFilters', () => {
    it('updates state if filters not empty', () => {
      const component = makeComponent(undefined, undefined, {
        quickFilters: [
          [
            '2',
            {
              columnType: IrisGridTestUtils.DEFAULT_TYPE,
              filterList: [
                {
                  operator: 'eq',
                  text: 'null',
                  value: null,
                  startColumnIndex: 0,
                },
              ],
            },
          ],
        ],
      });
      jest.spyOn(component, 'setState');
      expect(component.setState).not.toBeCalled();
      act(() => {
        component.rebuildFilters();
      });
      expect(component.setState).toBeCalled();
    });

    it('does not propose unchanged empty quick filters', () => {
      const component = makeComponent();
      component.tableUtils.makeAdvancedFilter = jest.fn();
      act(() => {
        component.setState({ advancedFilters: new Map([[0, {} as never]]) });
      });
      const requestQuickFiltersChange = jest.spyOn(
        component,
        'requestQuickFiltersChange'
      );

      act(() => {
        component.rebuildFilters();
      });

      expect(requestQuickFiltersChange).not.toHaveBeenCalled();
    });

    it('does not update state for empty filters', () => {
      const component = makeComponent();
      jest.spyOn(component, 'setState');
      act(() => {
        component.rebuildFilters();
      });
      expect(component.setState).not.toBeCalled();
    });
  });

  describe('column expand/collapse', () => {
    let model: IrisGridProxyModel & ExpandableColumnGridModel;
    let component: IrisGrid;

    beforeEach(() => {
      model = irisGridTestUtils.makeModel() as IrisGridProxyModel &
        ExpandableColumnGridModel;
      component = makeComponent(model);
      model.setColumnExpanded = jest.fn();
      model.isColumnExpanded = jest.fn(() => false);
      model.expandAllColumns = jest.fn();
      model.collapseAllColumns = jest.fn();
    });

    afterEach(() => {
      jest.clearAllMocks();
    });

    it('calls setColumnExpanded if model supports expandable columns', () => {
      asMock(isExpandableColumnGridModel).mockReturnValue(true);
      model.hasExpandableColumns = true;
      component.toggleExpandColumn(0);
      expect(model.setColumnExpanded).toHaveBeenCalled();
    });

    it('ignores setColumnExpanded and expand/collapse all if model does not support expandable columns', () => {
      asMock(isExpandableColumnGridModel).mockReturnValue(false);
      component.toggleExpandColumn(0);
      expect(model.setColumnExpanded).not.toHaveBeenCalled();

      component.expandAllColumns();
      expect(model.expandAllColumns).not.toHaveBeenCalled();

      component.collapseAllColumns();
      expect(model.collapseAllColumns).not.toHaveBeenCalled();
    });

    it('calls expandAllColumns if model supports expandable columns and expand all', () => {
      asMock(isExpandableColumnGridModel).mockReturnValue(true);
      model.isExpandAllColumnsAvailable = true;
      component.expandAllColumns();
      expect(model.expandAllColumns).toHaveBeenCalled();

      component.collapseAllColumns();
      expect(model.collapseAllColumns).toHaveBeenCalled();
    });

    it('ignores expandAllColumns if model does not support expand all', () => {
      asMock(isExpandableColumnGridModel).mockReturnValue(true);
      model.isExpandAllColumnsAvailable = false;

      component.expandAllColumns();
      expect(model.expandAllColumns).not.toHaveBeenCalled();

      component.collapseAllColumns();
      expect(model.collapseAllColumns).not.toHaveBeenCalled();
    });
  });
});

describe('handleTableChanged', () => {
  it('calls rebuildFilters for a partitioned model with partition mode', () => {
    const component = makeComponent();
    component.rebuildFilters = jest.fn();
    // Set partitionConfig while isPartitionedGridModel is still false so
    // IrisGridModelUpdater does not attempt to apply it to the regular model
    act(() => {
      component.setState({
        partitionConfig: { mode: 'partition', partitions: [] },
      });
    });
    // Mock true only for the handleTableChanged call; deps are unchanged so
    // IrisGridModelUpdater's updatePartitionConfig won't re-fire during the
    // movedColumns setState triggered inside handleTableChanged
    asMock(isPartitionedGridModel).mockReturnValue(true);
    act(() => {
      component.handleTableChanged();
    });
    asMock(isPartitionedGridModel).mockReturnValue(false);
    expect(component.rebuildFilters).toHaveBeenCalled();
  });
});

describe('Advanced Filter', () => {
  it.each([
    { columnIndex: -1, expectedVisibility: false },
    { columnIndex: 0, expectedVisibility: true },
    { columnIndex: 1, expectedVisibility: true },
  ])(
    'advanced filter button visibility is $expectedVisibility for column index $columnIndex',
    ({ columnIndex, expectedVisibility }) => {
      const model = irisGridTestUtils.makeModel();
      const ref = React.createRef<IrisGrid>();
      const { container } = render(
        <IrisGrid ref={ref} model={model} settings={DEFAULT_SETTINGS} />
      );

      act(() => {
        ref.current?.setState({
          focusedFilterBarColumn: columnIndex,
          isFilterBarShown: true,
        });
      });

      const advancedFilterButtons = container.querySelectorAll(
        '.advanced-filter-button'
      );

      expect(advancedFilterButtons.length > 0).toBe(expectedVisibility);
    }
  );

  it('renders the button and menu for columns provided by the metric calculator', () => {
    const model = irisGridTestUtils.makeModel();
    const sourceColumn = irisGridTestUtils.makeColumn('Source');
    const columns = [...model.columns];
    columns[-1] = sourceColumn;
    Object.defineProperty(model, 'columns', { get: () => columns });
    jest.spyOn(model, 'isFilterable').mockReturnValue(true);

    const getMetricCalculator = (
      ...args: ConstructorParameters<typeof IrisGridMetricCalculator>
    ) => {
      const calculator = new IrisGridMetricCalculator(...args);
      jest.spyOn(calculator, 'getAdvancedFilterColumns').mockReturnValue([-1]);
      jest
        .spyOn(calculator, 'getFilterInputCoordinates')
        .mockImplementation(index =>
          index === -1 ? { x: 0, y: 0, width: 100, height: 20 } : null
        );
      jest
        .spyOn(calculator, 'getAdvancedFilterMenuCoordinates')
        .mockImplementation(index =>
          index === -1 ? { x: 80, y: 0, width: 20, height: 20 } : null
        );
      return calculator;
    };

    const ref = React.createRef<IrisGrid>();
    const { container } = render(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        getMetricCalculator={getMetricCalculator}
      />
    );

    act(() => {
      ref.current?.setState({
        isFilterBarShown: true,
        advancedFilters: new Map([[-1, {} as never]]),
      });
    });

    expect(
      container.querySelectorAll('.advanced-filter-button.filter-set')
    ).toHaveLength(1);
    expect(
      container.querySelectorAll('.advanced-filter-menu-container')
    ).toHaveLength(1);
  });

  it('does not render an advanced filter button for a column without a menu', () => {
    const model = irisGridTestUtils.makeModel();
    const getMetricCalculator = (
      ...args: ConstructorParameters<typeof IrisGridMetricCalculator>
    ) => {
      const calculator = new IrisGridMetricCalculator(...args);
      // Quick filter input exists for the column, but no advanced filter menu
      jest
        .spyOn(calculator, 'getAdvancedFilterMenuCoordinates')
        .mockReturnValue(null);
      return calculator;
    };

    const ref = React.createRef<IrisGrid>();
    const { container } = render(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        getMetricCalculator={getMetricCalculator}
      />
    );

    act(() => {
      ref.current?.setState({
        isFilterBarShown: true,
        focusedFilterBarColumn: 0,
        advancedFilters: new Map([[1, {} as never]]),
      });
    });

    expect(container.querySelector('.iris-grid-input-field')).not.toBeNull();
    expect(container.querySelectorAll('.advanced-filter-button')).toHaveLength(
      0
    );
    expect(
      container.querySelectorAll('.advanced-filter-menu-container')
    ).toHaveLength(0);
  });

  it('does not render a button in the focused input for a column excluded from getAdvancedFilterColumns', () => {
    const model = irisGridTestUtils.makeModel();
    const getMetricCalculator = (
      ...args: ConstructorParameters<typeof IrisGridMetricCalculator>
    ) => {
      const calculator = new IrisGridMetricCalculator(...args);
      // Coordinates still resolve for column 0, but it is not an advanced filter column
      jest.spyOn(calculator, 'getAdvancedFilterColumns').mockReturnValue([1]);
      return calculator;
    };

    const ref = React.createRef<IrisGrid>();
    const { container } = render(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        getMetricCalculator={getMetricCalculator}
      />
    );

    act(() => {
      ref.current?.setState({
        isFilterBarShown: true,
        focusedFilterBarColumn: 0,
      });
    });

    expect(container.querySelector('.iris-grid-input-field')).not.toBeNull();
    expect(
      container.querySelectorAll(
        '.iris-grid-input-autosized-wrapper .advanced-filter-button'
      )
    ).toHaveLength(0);

    act(() => {
      ref.current?.setState({ focusedFilterBarColumn: 1 });
    });

    expect(
      container.querySelectorAll(
        '.iris-grid-input-autosized-wrapper .advanced-filter-button'
      )
    ).toHaveLength(1);
  });

  describe('handleAdvancedFilterSortChange', () => {
    function makeSortComponent(sorts: readonly SortDescriptor[] = []) {
      const model = irisGridTestUtils.makeModel();
      const sourceColumn = irisGridTestUtils.makeColumn('Source', 'int');
      const columns = [...model.columns];
      columns[-1] = sourceColumn;
      Object.defineProperty(model, 'columns', { get: () => columns });
      Object.defineProperty(model, 'sort', {
        get: () => sorts,
        set: jest.fn(),
      });
      jest
        .spyOn(model, 'getColumnIndexByName')
        .mockImplementation(name =>
          name === 'Source' ? -1 : columns.findIndex(c => c.name === name)
        );
      const onSortsChange = jest.fn();
      const component = makeComponent(model, undefined, {
        isSortsControlled: true,
        sorts,
        onSortsChange,
      });
      return { component, sourceColumn, onSortsChange };
    }

    const sourceAsc: SortDescriptor = {
      column: { name: 'Source', type: 'int' },
      direction: 'ASC',
      isAbs: false,
    };

    it.each(['ASC', 'DESC'] as const)(
      'requests a %s sort descriptor for a column at a negative index',
      direction => {
        const { component, sourceColumn, onSortsChange } = makeSortComponent();

        component.handleAdvancedFilterSortChange(sourceColumn, direction);

        expect(onSortsChange).toHaveBeenCalledWith([
          { ...sourceAsc, direction },
        ]);
      }
    );

    it('removes the sort when the same direction is requested again', () => {
      const { component, sourceColumn, onSortsChange } = makeSortComponent([
        sourceAsc,
      ]);

      component.handleAdvancedFilterSortChange(sourceColumn, 'ASC');

      expect(onSortsChange).toHaveBeenCalledWith([]);
    });

    it('adds to the existing sorts', () => {
      const existingSort: SortDescriptor = {
        column: { name: '0', type: IrisGridTestUtils.DEFAULT_TYPE },
        direction: 'DESC',
        isAbs: false,
      };
      const { component, sourceColumn, onSortsChange } = makeSortComponent([
        existingSort,
      ]);

      component.handleAdvancedFilterSortChange(sourceColumn, 'ASC', true);

      expect(onSortsChange).toHaveBeenCalledWith([existingSort, sourceAsc]);
    });
  });
});

describe('setAdvancedFilter', () => {
  const options: AdvancedFilterOptions = {
    filterItems: [{ selectedType: 'eq', value: 'a' }],
    filterOperators: [],
    invertSelection: true,
    selectedValues: [],
  };

  function makeFilter() {
    return irisGridTestUtils
      .makeColumn()
      .filter()
      .eq(dh.FilterValue.ofString('a'));
  }

  it('ignores a filter with options equal to the existing filter', () => {
    const component = makeComponent();
    act(() => component.setAdvancedFilter(0, makeFilter(), options));
    const { advancedFilters } = component.state;
    jest.spyOn(component, 'startLoading');

    act(() =>
      component.setAdvancedFilter(0, makeFilter(), {
        ...options,
        filterItems: [{ selectedType: 'eq', value: 'a' }],
      })
    );

    expect(component.state.advancedFilters).toBe(advancedFilters);
    expect(component.startLoading).not.toHaveBeenCalled();
  });

  it('ignores clearing a filter that is not set', () => {
    const component = makeComponent();
    const { advancedFilters } = component.state;

    act(() => component.setAdvancedFilter(0, null, options));

    expect(component.state.advancedFilters).toBe(advancedFilters);
  });

  it('updates the filter when the options change', () => {
    const component = makeComponent();
    act(() => component.setAdvancedFilter(0, makeFilter(), options));
    const newOptions = { ...options, invertSelection: false };

    act(() => component.setAdvancedFilter(0, makeFilter(), newOptions));

    expect(component.state.advancedFilters.get(0)?.options).toBe(newOptions);
  });

  it('clears an existing filter', () => {
    const component = makeComponent();
    act(() => component.setAdvancedFilter(0, makeFilter(), options));

    act(() => component.setAdvancedFilter(0, null, options));

    expect(component.state.advancedFilters.size).toBe(0);
  });

  it('applies the filter to the model once when a lower priority update is pending', () => {
    const table = irisGridTestUtils.makeTable();
    const applyFilter = jest.spyOn(table, 'applyFilter');
    const component = makeComponent(irisGridTestUtils.makeModel(table));
    act(() => {
      component.setState({ hoverAdvancedFilter: 0 });
    });
    const callsBefore = applyFilter.mock.calls.length;

    act(() => {
      // Like the advanced filter button's mouseleave firing right before the
      // click on Done: React renders the filter update first and re-runs
      // any state updaters when it later applies the skipped update
      React.startTransition(() => {
        component.setState({ hoverAdvancedFilter: null });
      });
      component.setAdvancedFilter(0, makeFilter(), options);
    });

    // Confirms the deferred update was flushed, so the updater replay happened
    expect(component.state.hoverAdvancedFilter).toBeNull();
    expect(applyFilter.mock.calls.length - callsBefore).toBe(1);
  });

  it('keeps both filters when called for two columns in the same batch', () => {
    const component = makeComponent();
    const filter0 = makeFilter();
    const filter1 = irisGridTestUtils
      .makeColumn()
      .filter()
      .eq(dh.FilterValue.ofString('b'));

    act(() => {
      component.setAdvancedFilter(0, filter0, options);
      component.setAdvancedFilter(1, filter1, options);
    });

    expect(component.state.advancedFilters.get(0)?.filter).toBe(filter0);
    expect(component.state.advancedFilters.get(1)?.filter).toBe(filter1);
  });

  it('applies two batched filters to the model once when a lower priority update is pending', () => {
    const table = irisGridTestUtils.makeTable();
    const applyFilter = jest.spyOn(table, 'applyFilter');
    const component = makeComponent(irisGridTestUtils.makeModel(table));
    act(() => {
      component.setState({ hoverAdvancedFilter: 0 });
    });
    const callsBefore = applyFilter.mock.calls.length;
    const filter0 = makeFilter();
    const filter1 = irisGridTestUtils
      .makeColumn()
      .filter()
      .eq(dh.FilterValue.ofString('b'));

    act(() => {
      React.startTransition(() => {
        component.setState({ hoverAdvancedFilter: null });
      });
      component.setAdvancedFilter(0, filter0, options);
      component.setAdvancedFilter(1, filter1, options);
    });

    expect(component.state.hoverAdvancedFilter).toBeNull();
    expect(component.state.advancedFilters.get(0)?.filter).toBe(filter0);
    expect(component.state.advancedFilters.get(1)?.filter).toBe(filter1);
    expect(applyFilter.mock.calls.length - callsBefore).toBe(1);
  });

  it('applies a filter batched after clearAllFilters on the same column', () => {
    const component = makeComponent();
    act(() => component.setAdvancedFilter(0, makeFilter(), options));
    const filter = makeFilter();

    // A plugin resetting and re-applying filters in one event handler
    act(() => {
      component.clearAllFilters();
      component.setAdvancedFilter(0, filter, options);
    });

    expect(component.state.advancedFilters.get(0)?.filter).toBe(filter);
  });

  it('applies the last of several filters on the same column in one batch', () => {
    const component = makeComponent();
    const newOptions = { ...options, invertSelection: false };

    act(() => {
      component.setAdvancedFilter(0, makeFilter(), options);
      component.setAdvancedFilter(0, makeFilter(), newOptions);
    });

    expect(component.state.advancedFilters.get(0)?.options).toBe(newOptions);
  });
});

describe('updateQuickFilters', () => {
  it('stores the map reference directly (no cloning) when called with a map', () => {
    const component = makeComponent();
    const filterMap: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'foo', filter: null }],
    ]);
    act(() => {
      component.updateQuickFilters(filterMap);
    });
    expect(component.state.quickFilters).toBe(filterMap);
  });

  it('stores EMPTY_MAP when called with null', () => {
    const component = makeComponent();
    // Seed a non-empty map first so we can confirm it is replaced
    act(() => {
      component.updateQuickFilters(
        new Map([[0, { text: 'foo', filter: null }]])
      );
    });
    act(() => {
      component.updateQuickFilters(null);
    });
    expect(component.state.quickFilters.size).toBe(0);
  });

  it('re-applies quickFilters when the prop reference changes', () => {
    const model = irisGridTestUtils.makeModel();
    const ref = React.createRef<IrisGrid>();
    const filter1: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'a', filter: null }],
    ]);
    const filter2: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'b', filter: null }],
    ]);

    const { rerender } = render(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        quickFilters={filter1}
      />
    );

    act(() => undefined); // flush

    // Swap to a new reference — componentDidUpdate should call updateQuickFilters
    jest.spyOn(ref.current!, 'updateQuickFilters');

    rerender(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        quickFilters={filter2}
      />
    );

    expect(ref.current!.updateQuickFilters).toHaveBeenCalledWith(filter2);
    expect(ref.current!.state.quickFilters).toBe(filter2);
  });

  it('does NOT re-apply quickFilters when the same reference is passed again', () => {
    const model = irisGridTestUtils.makeModel();
    const ref = React.createRef<IrisGrid>();
    const filter: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'a', filter: null }],
    ]);

    const { rerender } = render(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        quickFilters={filter}
      />
    );

    act(() => undefined);

    jest.spyOn(ref.current!, 'updateQuickFilters');

    // Re-render with the exact same reference — should be a no-op
    rerender(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        quickFilters={filter}
      />
    );

    expect(ref.current!.updateQuickFilters).not.toHaveBeenCalled();
  });

  it('does not request a quick filter change when the filter bar value is unchanged', () => {
    const component = makeComponent();
    act(() => {
      component.setState({
        focusedFilterBarColumn: 0,
        isFilterBarShown: true,
      });
      component.updateQuickFilters(
        new Map([[0, { text: 'foo', filter: null }]])
      );
    });
    jest.spyOn(component, 'requestQuickFiltersChange');

    act(() => component.handleFilterBarChange('foo'));
    expect(component.requestQuickFiltersChange).not.toHaveBeenCalled();

    act(() => component.handleFilterBarChange('bar'));
    expect(component.requestQuickFiltersChange).toHaveBeenCalledTimes(1);
  });

  it('forwards an unchanged filter bar value to the parent when controlled', () => {
    const onQuickFiltersChange = jest.fn();
    const ref = React.createRef<IrisGrid>();
    render(
      <IrisGrid
        ref={ref}
        model={irisGridTestUtils.makeModel()}
        settings={DEFAULT_SETTINGS}
        isQuickFiltersControlled
        quickFilters={new Map()}
        onQuickFiltersChange={onQuickFiltersChange}
      />
    );
    act(() => {
      ref.current?.setState({
        focusedFilterBarColumn: 0,
        isFilterBarShown: true,
      });
    });

    // Typed value sent to the parent, then Escape restores the empty value
    // before the parent has echoed the typed value back
    act(() => ref.current?.handleFilterBarChange('foo'));
    act(() => ref.current?.handleFilterBarChange(''));

    expect(onQuickFiltersChange).toHaveBeenCalledTimes(2);
    expect(onQuickFiltersChange).toHaveBeenLastCalledWith(new Map());
  });
});

describe('controlled sorts and quick filters', () => {
  it('applies new parent sorts while controlled', () => {
    const model = irisGridTestUtils.makeModel();
    const ref = React.createRef<IrisGrid>();
    const sorts = [{ column: 'A', direction: 'ASC', isAbs: false }] as const;
    const { rerender } = render(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        isSortsControlled
        sorts={[]}
      />
    );
    jest.spyOn(ref.current!, 'updateSorts');

    rerender(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        isSortsControlled
        sorts={sorts}
      />
    );

    expect(ref.current!.updateSorts).toHaveBeenCalledWith(sorts);
  });

  it('reports controlled sort changes without updating internal state', () => {
    const onSortsChange = jest.fn();
    const component = makeComponent(undefined, undefined, {
      isSortsControlled: true,
      onSortsChange,
    });
    const sorts = [{ column: 'A', direction: 'ASC', isAbs: false }] as const;
    jest.spyOn(component, 'updateSorts');

    act(() => component.requestSortsChange(sorts));

    expect(onSortsChange).toHaveBeenCalledWith(sorts);
    expect(component.updateSorts).not.toHaveBeenCalled();
  });

  it('updates internal sort state when uncontrolled', () => {
    const onSortsChange = jest.fn();
    const component = makeComponent(undefined, undefined, { onSortsChange });
    const sorts = [{ column: 'A', direction: 'ASC', isAbs: false }] as const;
    jest.spyOn(component, 'updateSorts');

    component.requestSortsChange(sorts);

    expect(onSortsChange).toHaveBeenCalledWith(sorts);
    expect(component.updateSorts).toHaveBeenCalledWith(sorts);
  });

  it('reports controlled quick-filter changes without updating internal state', () => {
    const onQuickFiltersChange = jest.fn();
    const component = makeComponent(undefined, undefined, {
      isQuickFiltersControlled: true,
      onQuickFiltersChange,
    });
    const quickFilters: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'foo', filter: null }],
    ]);
    jest.spyOn(component, 'updateQuickFilters');

    act(() => component.requestQuickFiltersChange(quickFilters));

    expect(onQuickFiltersChange).toHaveBeenCalledWith(quickFilters);
    expect(component.updateQuickFilters).not.toHaveBeenCalled();
  });

  it('updates internal quick filters when uncontrolled', () => {
    const onQuickFiltersChange = jest.fn();
    const component = makeComponent(undefined, undefined, {
      onQuickFiltersChange,
    });
    const quickFilters: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'foo', filter: null }],
    ]);
    jest.spyOn(component, 'updateQuickFilters');

    component.requestQuickFiltersChange(quickFilters);

    expect(onQuickFiltersChange).toHaveBeenCalledWith(quickFilters);
    expect(component.updateQuickFilters).toHaveBeenCalledWith(quickFilters);
  });
});

describe('removing custom columns', () => {
  /**
   * Renders a grid on a table with custom columns and filters, then removes
   * the custom column named `A` and reports the table's new columns
   */
  function removeCustomColumnA({
    columnNames,
    customColumns,
    newColumnNames,
    quickFilterColumn,
    advancedFilterColumn,
    frozenColumnsBeforeChange,
  }: {
    columnNames: string[];
    customColumns: string[];
    newColumnNames: string[];
    quickFilterColumn: string;
    advancedFilterColumn: string;
    /** Columns to freeze before the table reports its new columns */
    frozenColumnsBeforeChange?: string[];
  }) {
    const columns = columnNames.map((name, index) =>
      irisGridTestUtils.makeColumn(name, undefined, index)
    );
    const table = irisGridTestUtils.makeTable({ columns });
    const model = irisGridTestUtils.makeModel(table);
    const quickFilter = { text: 'quick', filter: null };
    const advancedFilter = { filter: null, options: {} };
    const onQuickFiltersChange = jest.fn();
    const component = makeComponent(model, undefined, {
      customColumns,
      onQuickFiltersChange,
      quickFilters: new Map([
        [columnNames.indexOf(quickFilterColumn), quickFilter],
      ]),
      advancedFilters: new Map([
        [columnNames.indexOf(advancedFilterColumn), advancedFilter],
      ]),
    });
    expect(component.state.isReady).toBe(true);
    expect(model.customColumns).toEqual(customColumns);

    act(() => {
      component.handleUpdateCustomColumns(
        customColumns.filter(formula => !formula.startsWith('A='))
      );
    });
    // Removing an unfiltered column leaves the number of filters unchanged
    expect(onQuickFiltersChange).not.toHaveBeenCalled();
    expect(component.state.customColumns).not.toEqual(customColumns);

    if (frozenColumnsBeforeChange != null) {
      // Reports a columns change without changing the columns
      act(() => {
        model.updateFrozenColumns(frozenColumnsBeforeChange);
      });
      expect(onQuickFiltersChange).not.toHaveBeenCalled();
    }

    act(() => {
      table.columns = newColumnNames.map(name =>
        columns.find(column => column.name === name)
      );
      table.fireEvent(dh.Table.EVENT_CUSTOMCOLUMNSCHANGED);
    });

    return { component, onQuickFiltersChange, quickFilter, advancedFilter };
  }

  it('moves filters on later columns to their new index', () => {
    const { component, onQuickFiltersChange, quickFilter, advancedFilter } =
      removeCustomColumnA({
        columnNames: ['X', 'A', 'B', 'C'],
        customColumns: ['A=1', 'B=2', 'C=3'],
        newColumnNames: ['X', 'B', 'C'],
        quickFilterColumn: 'B',
        advancedFilterColumn: 'C',
      });

    expect(onQuickFiltersChange).toHaveBeenCalledWith(
      new Map([[1, quickFilter]])
    );
    expect(component.state.quickFilters).toEqual(new Map([[1, quickFilter]]));
    expect(component.state.advancedFilters).toEqual(
      new Map([[2, advancedFilter]])
    );
  });

  it('moves filters when a column is frozen before the new columns arrive', () => {
    const { component, onQuickFiltersChange, quickFilter, advancedFilter } =
      removeCustomColumnA({
        columnNames: ['X', 'A', 'B', 'C'],
        customColumns: ['A=1', 'B=2', 'C=3'],
        newColumnNames: ['X', 'B', 'C'],
        quickFilterColumn: 'B',
        advancedFilterColumn: 'C',
        frozenColumnsBeforeChange: ['X'],
      });

    expect(onQuickFiltersChange).toHaveBeenCalledWith(
      new Map([[1, quickFilter]])
    );
    expect(component.state.advancedFilters).toEqual(
      new Map([[2, advancedFilter]])
    );
  });

  it('keeps filters in place when the column replaced an existing one', () => {
    const { component, onQuickFiltersChange, quickFilter, advancedFilter } =
      removeCustomColumnA({
        columnNames: ['A', 'B', 'C'],
        customColumns: ['A=1'],
        newColumnNames: ['A', 'B', 'C'],
        quickFilterColumn: 'B',
        advancedFilterColumn: 'C',
      });

    expect(onQuickFiltersChange).not.toHaveBeenCalled();
    expect(component.state.quickFilters).toEqual(new Map([[1, quickFilter]]));
    expect(component.state.advancedFilters).toEqual(
      new Map([[2, advancedFilter]])
    );
  });
});

describe('controlled state regression paths', () => {
  it('synchronizes controlled values when entering controlled mode', () => {
    const model = irisGridTestUtils.makeModel();
    const quickFilters: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'a', filter: null }],
    ]);
    const sorts = [model.columns[0].sort().asc()];
    const ref = React.createRef<IrisGrid>();
    const { rerender } = render(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        quickFilters={quickFilters}
        sorts={sorts}
      />
    );

    act(() => {
      ref.current?.setState({ quickFilters: new Map(), sorts: [] });
    });

    rerender(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        quickFilters={quickFilters}
        sorts={sorts}
        isQuickFiltersControlled
        isSortsControlled
      />
    );

    expect(ref.current?.state.quickFilters).toBe(quickFilters);
    expect(ref.current?.state.sorts).toBe(sorts);
  });

  it('proposes input-filter quick-filter changes without applying them', () => {
    const model = irisGridTestUtils.makeModel();
    const onQuickFiltersChange = jest.fn();
    const component = makeComponent(model, undefined, {
      isQuickFiltersControlled: true,
      onQuickFiltersChange,
    });

    act(() => {
      component.applyInputFilters([
        {
          name: model.columns[0].name,
          type: model.columns[0].type,
          value: 'a',
        },
      ]);
    });

    expect(onQuickFiltersChange).toHaveBeenCalledWith(expect.any(Map));
    expect(onQuickFiltersChange.mock.calls[0][0].get(0)?.text).toBe('a');
    expect(component.state.quickFilters.size).toBe(0);
  });

  it('proposes custom-column filter and sort removals without applying them', () => {
    const model = irisGridTestUtils.makeModel();
    const columnName = model.columns[0].name;
    jest
      .spyOn(IrisGridUtils, 'getRemovedCustomColumnNames')
      .mockReturnValue([columnName]);
    jest
      .spyOn(IrisGridUtils, 'removeFiltersInColumns')
      .mockReturnValue(new Map());
    jest.spyOn(IrisGridUtils, 'removeSortsInColumns').mockReturnValue([]);
    const quickFilters: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'a', filter: null }],
    ]);
    const sorts = [model.columns[0].sort().asc()];
    const onQuickFiltersChange = jest.fn();
    const onSortsChange = jest.fn();
    const component = makeComponent(model, undefined, {
      isQuickFiltersControlled: true,
      isSortsControlled: true,
      onQuickFiltersChange,
      onSortsChange,
      quickFilters,
      sorts,
    });

    act(() => {
      component.handleUpdateCustomColumns([]);
    });

    expect(onQuickFiltersChange).toHaveBeenCalledWith(expect.any(Map));
    expect(
      onQuickFiltersChange.mock.calls.some(([filters]) => filters.size === 0)
    ).toBe(true);
    expect(onSortsChange).toHaveBeenCalledWith([]);
    expect(component.state.quickFilters.get(0)?.text).toBe('a');
    expect(component.state.sorts).toBe(sorts);
  });

  it('proposes sort clears from rollup and select-distinct changes', () => {
    const model = irisGridTestUtils.makeModel();
    const sorts = [model.columns[0].sort().asc()];
    const onSortsChange = jest.fn();
    const component = makeComponent(model, undefined, {
      isSortsControlled: true,
      onSortsChange,
      sorts,
    });

    act(() => {
      component.handleRollupChange({
        columns: [],
        showConstituents: true,
        showNonAggregatedColumns: true,
      });
      component.handleSelectDistinctChanged([model.columns[0].name]);
    });

    expect(onSortsChange).toHaveBeenCalledTimes(2);
    expect(onSortsChange).toHaveBeenNthCalledWith(1, []);
    expect(onSortsChange).toHaveBeenNthCalledWith(2, []);
    expect(component.state.sorts).toBe(sorts);
  });
});
