import React, { useRef } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import dh from '@deephaven/jsapi-shim';
import { DateUtils, type Settings, TableUtils } from '@deephaven/jsapi-utils';
import { TestUtils } from '@deephaven/test-utils';
import { type TypeValue } from '@deephaven/filters';
import { type dh as dhType } from '@deephaven/jsapi-types';
import {
  type ExpandableColumnGridModel,
  GridRange,
  isExpandableColumnGridModel,
  RangedSelection,
} from '@deephaven/grid';
import IrisGrid from './IrisGrid';
import IrisGridTestUtils from './IrisGridTestUtils';
import IrisGridUtils from './IrisGridUtils';
import type IrisGridProxyModel from './IrisGridProxyModel';
import { isPartitionedGridModel } from './PartitionedGridModel';
import { type ReadonlyQuickFilterMap } from './CommonTypes';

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
      aggregationSettings: { aggregations: [], showOnTop: false },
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
});

describe('setAdvancedFilter', () => {
  it('applies the filter to the model once when a lower priority update is pending', () => {
    const table = irisGridTestUtils.makeTable();
    const applyFilter = jest.spyOn(table, 'applyFilter');
    const component = makeComponent(irisGridTestUtils.makeModel(table));
    act(() => {
      component.setState({ hoverAdvancedFilter: 0 });
    });
    const callsBefore = applyFilter.mock.calls.length;
    const filter = irisGridTestUtils
      .makeColumn()
      .filter()
      .eq(dh.FilterValue.ofString('a'));

    act(() => {
      // Like the advanced filter button's mouseleave firing right before the
      // click on Done: React renders the filter update first and re-runs
      // any state updaters when it later applies the skipped update
      React.startTransition(() => {
        component.setState({ hoverAdvancedFilter: null });
      });
      component.setAdvancedFilter(0, filter, {
        filterItems: [{ selectedType: 'eq', value: 'a' }],
        filterOperators: [],
        invertSelection: true,
        selectedValues: [],
      });
    });

    // Confirms the deferred update was flushed, so the updater replay happened
    expect(component.state.hoverAdvancedFilter).toBeNull();
    expect(applyFilter.mock.calls.length - callsBefore).toBe(1);
  });

  it('keeps both filters when called for two columns in the same batch', () => {
    const component = makeComponent();
    const options = {
      filterItems: [{ selectedType: 'eq', value: 'a' }],
      filterOperators: [],
      invertSelection: true,
      selectedValues: [],
    };
    const filter0 = irisGridTestUtils
      .makeColumn()
      .filter()
      .eq(dh.FilterValue.ofString('a'));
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

describe('read-only sorts and quick filters', () => {
  it('ignores user sort changes while sorts are read-only', () => {
    const model = irisGridTestUtils.makeModel();
    const sorts = [model.columns[0].sort().asc()];
    const onSortsChange = jest.fn();
    const component = makeComponent(model, undefined, {
      isSortsReadOnly: true,
      onSortsChange,
      sorts,
    });
    jest.spyOn(component, 'updateSorts');

    act(() => {
      component.sortColumn(0);
      component.toggleSort(0, false);
      component.handleAdvancedFilterSortChange(
        model.columns[0],
        TableUtils.sortDirection.descending
      );
    });

    expect(onSortsChange).not.toHaveBeenCalled();
    expect(component.updateSorts).not.toHaveBeenCalled();
    expect(component.state.sorts).toBe(sorts);
  });

  it('applies requested sort changes while sorts are read-only', () => {
    const model = irisGridTestUtils.makeModel();
    const onSortsChange = jest.fn();
    const component = makeComponent(model, undefined, {
      isSortsReadOnly: true,
      onSortsChange,
      sorts: [model.columns[0].sort().asc()],
    });

    act(() => {
      component.requestSortsChange([]);
    });

    expect(onSortsChange).toHaveBeenCalledWith([]);
    expect(component.state.sorts).toEqual([]);
  });

  it('ignores user quick filter changes while quick filters are read-only', () => {
    const quickFilters: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'a', filter: null }],
    ]);
    const onQuickFiltersChange = jest.fn();
    const component = makeComponent(undefined, undefined, {
      isQuickFiltersReadOnly: true,
      onQuickFiltersChange,
      quickFilters,
    });
    onQuickFiltersChange.mockClear();

    act(() => {
      component.setQuickFilter(1, null, 'b');
      component.removeQuickFilter(0);
      component.removeColumnFilter(0);
      component.handleFilterBarChange('b');
    });

    expect(onQuickFiltersChange).not.toHaveBeenCalled();
    expect(component.state.quickFilters.get(0)?.text).toBe('a');
  });

  it('clears advanced filters and search but keeps read-only quick filters', () => {
    const quickFilters: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'a', filter: null }],
    ]);
    const onQuickFiltersChange = jest.fn();
    const component = makeComponent(undefined, undefined, {
      isQuickFiltersReadOnly: true,
      onQuickFiltersChange,
      quickFilters,
    });
    onQuickFiltersChange.mockClear();
    act(() => {
      component.setState({
        advancedFilters: new Map([
          [
            1,
            {
              filter: null,
              options: {
                filterItems: [],
                filterOperators: [],
                invertSelection: false,
                selectedValues: [],
              },
            },
          ],
        ]),
        searchValue: 'b',
        searchFilter: TestUtils.createMockProxy<dhType.FilterCondition>(),
      });
    });

    act(() => {
      component.clearAllFilters();
    });

    expect(onQuickFiltersChange).not.toHaveBeenCalled();
    expect(component.state.quickFilters.get(0)?.text).toBe('a');
    expect(component.state.advancedFilters.size).toBe(0);
    expect(component.state.searchFilter).toBeUndefined();
  });

  it('ignores the clear filters shortcut for read-only quick filters', () => {
    const quickFilters: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'a', filter: null }],
    ]);
    const onQuickFiltersChange = jest.fn();
    const component = makeComponent(undefined, undefined, {
      isQuickFiltersReadOnly: true,
      onQuickFiltersChange,
      quickFilters,
    });
    onQuickFiltersChange.mockClear();

    act(() => {
      keyDown('e', component, { ctrlKey: true, shiftKey: true });
    });

    expect(onQuickFiltersChange).not.toHaveBeenCalled();
    expect(component.state.quickFilters.get(0)?.text).toBe('a');
  });

  it('clears filters and sorts again once read-only is turned off', () => {
    const model = irisGridTestUtils.makeModel();
    const ref = React.createRef<IrisGrid>();
    const quickFilters: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'a', filter: null }],
    ]);
    const sorts = [model.columns[0].sort().asc()];
    const { rerender } = render(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        quickFilters={quickFilters}
        sorts={sorts}
        isQuickFiltersReadOnly
        isSortsReadOnly
      />
    );

    rerender(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        quickFilters={quickFilters}
        sorts={sorts}
      />
    );
    act(() => {
      ref.current?.clearAllFilters();
      ref.current?.toggleSort(0, false);
    });

    expect(ref.current?.state.quickFilters.size).toBe(0);
    expect(ref.current?.state.sorts).not.toBe(sorts);
  });

  it('ignores input filters, links and filter sets while quick filters are read-only', () => {
    const model = irisGridTestUtils.makeModel();
    const onQuickFiltersChange = jest.fn();
    const quickFilters: ReadonlyQuickFilterMap = new Map([
      [0, { text: 'a', filter: null }],
    ]);
    const component = makeComponent(model, undefined, {
      isQuickFiltersReadOnly: true,
      onQuickFiltersChange,
      quickFilters,
    });
    onQuickFiltersChange.mockClear();
    const advancedFilters = new Map([
      [
        1,
        {
          filter: null,
          options: {
            filterItems: [],
            filterOperators: [],
            invertSelection: false,
            selectedValues: [],
          },
        },
      ],
    ]);

    let didInputFiltersChange = true;
    act(() => {
      didInputFiltersChange = component.applyInputFilters(
        [
          {
            name: model.columns[0].name,
            type: model.columns[0].type,
            value: 'b',
          },
        ],
        true
      );
      component.setFilterMap(
        new Map([
          [
            model.columns[0].name,
            {
              columnType: model.columns[0].type,
              filterList: [
                { operator: 'eq', text: 'b', value: 'b', startColumnIndex: 0 },
              ],
            },
          ],
        ])
      );
      component.setFilters({ quickFilters: new Map(), advancedFilters });
    });

    expect(didInputFiltersChange).toBe(false);
    expect(onQuickFiltersChange).not.toHaveBeenCalled();
    expect(component.state.quickFilters.size).toBe(1);
    expect(component.state.quickFilters.get(0)?.text).toBe('a');
    expect(component.state.advancedFilters).toBe(advancedFilters);
  });

  it('does not start loading for input filter prop changes while quick filters are read-only', () => {
    const model = irisGridTestUtils.makeModel();
    const ref = React.createRef<IrisGrid>();
    const { rerender } = render(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        isQuickFiltersReadOnly
      />
    );
    const startLoading = jest.spyOn(ref.current!, 'startLoading');

    rerender(
      <IrisGrid
        ref={ref}
        model={model}
        settings={DEFAULT_SETTINGS}
        isQuickFiltersReadOnly
        inputFilters={[
          {
            name: model.columns[0].name,
            type: model.columns[0].type,
            value: 'b',
          },
        ]}
      />
    );

    expect(startLoading).not.toHaveBeenCalled();
    expect(ref.current?.state.quickFilters.size).toBe(0);
  });

  it('clears read-only quick filters when clearAllFilters is forced', () => {
    const onQuickFiltersChange = jest.fn();
    const component = makeComponent(undefined, undefined, {
      isQuickFiltersReadOnly: true,
      onQuickFiltersChange,
      quickFilters: new Map([[0, { text: 'a', filter: null }]]),
    });
    onQuickFiltersChange.mockClear();

    act(() => {
      component.clearAllFilters(true);
    });

    expect(onQuickFiltersChange).toHaveBeenCalledWith(new Map());
    expect(component.state.quickFilters.size).toBe(0);
  });

  it('clears read-only filters and sorts when a rollup changes the columns', () => {
    const model = irisGridTestUtils.makeModel();
    const onQuickFiltersChange = jest.fn();
    const onSortsChange = jest.fn();
    const component = makeComponent(model, undefined, {
      isQuickFiltersReadOnly: true,
      isSortsReadOnly: true,
      onQuickFiltersChange,
      onSortsChange,
      quickFilters: new Map([[0, { text: 'a', filter: null }]]),
      sorts: [model.columns[0].sort().asc()],
    });

    act(() => {
      component.handleRollupChange({
        columns: [],
        showConstituents: true,
        showNonAggregatedColumns: true,
      });
    });

    expect(onQuickFiltersChange).toHaveBeenCalledWith(new Map());
    expect(onSortsChange).toHaveBeenCalledWith([]);
  });

  it('does not focus the filter bar while quick filters are read-only', () => {
    const component = makeComponent(undefined, undefined, {
      isQuickFiltersReadOnly: true,
    });

    act(() => {
      component.focusFilterBar(0);
    });

    expect(component.state.focusedFilterBarColumn).toBeNull();
  });
});
