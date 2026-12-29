import deepEqual from 'deep-equal';
import {
  GridUtils,
  GridRange,
  type MoveOperation,
  type GridMetrics,
} from '@deephaven/grid';
import dh from '@deephaven/jsapi-shim';
import type { dh as DhType } from '@deephaven/jsapi-types';
import { type TypeValue as FilterTypeValue } from '@deephaven/filters';
import { DateUtils } from '@deephaven/jsapi-utils';
import type { AdvancedFilter } from './CommonTypes';
import { type FilterData } from './IrisGrid';
import { IrisGridMetricCalculator } from './IrisGridMetricCalculator';
import IrisGridTestUtils from './IrisGridTestUtils';
import IrisGridUtils, {
  type DehydratedGridState,
  type DehydratedIrisGridState,
  type DehydratedSort,
  GRID_STATE_DEFAULTS,
  IRIS_GRID_PANEL_STATE_DEFAULTS,
  IRIS_GRID_STATE_DEFAULTS,
  type LegacyDehydratedSort,
} from './IrisGridUtils';
import type { IrisGridThemeType } from './IrisGridTheme';
import type AdvancedSettingsType from './sidebar/AdvancedSettingsType';
import AggregationOperation from './sidebar/aggregations/AggregationOperation';
import { type Aggregation } from './sidebar/aggregations/Aggregations';
import {
  FormatterType,
  FormatStyleType,
  type FormattingRule as SidebarFormattingRule,
  StringCondition,
} from './sidebar/conditional-formatting/ConditionalFormattingUtils';

const irisGridUtils = new IrisGridUtils(dh);
const irisGridTestUtils = new IrisGridTestUtils(dh);

function makeColumn(index: number): DhType.Column {
  return irisGridTestUtils.makeColumn(
    `${index}`,
    IrisGridTestUtils.DEFAULT_TYPE,
    index
  );
}

function makeTable({
  columns = irisGridTestUtils.makeColumns(10, 'name_'),
  sort = [] as DhType.Sort[],
} = {}): DhType.Table {
  return irisGridTestUtils.makeTable({
    columns,
    sort,
  });
}

describe('quickfilters tests', () => {
  it('exports/imports empty list', () => {
    const table = irisGridTestUtils.makeTable();
    const filters = new Map();
    const exportedFilters = IrisGridUtils.dehydrateQuickFilters(filters);
    expect(exportedFilters).toEqual([]);

    const importedFilters = irisGridUtils.hydrateQuickFilters(
      table.columns,
      exportedFilters
    );
    expect(importedFilters).toEqual(filters);
  });

  it('exports/imports quickFilters', () => {
    const table = irisGridTestUtils.makeTable();
    const column = 9;
    const text = '>1000';
    const filter = irisGridTestUtils.makeFilter();
    const quickFilters = new Map([[column, { text, filter }]]);

    const exportedFilters = IrisGridUtils.dehydrateQuickFilters(quickFilters);
    expect(exportedFilters).toEqual([
      [column, expect.objectContaining({ text })],
    ]);

    const importedFilters = irisGridUtils.hydrateQuickFilters(
      table.columns,
      exportedFilters
    );
    expect(importedFilters).toEqual(
      new Map([
        [
          column,
          expect.objectContaining({
            text,
            filter: expect.objectContaining({}),
          }),
        ],
      ])
    );
  });
});

describe('advanced filter tests', () => {
  it('exports/imports empty list', () => {
    const table = irisGridTestUtils.makeTable();
    const filters = new Map();
    const exportedFilters = irisGridUtils.dehydrateAdvancedFilters(
      table.columns,
      filters
    );
    expect(exportedFilters).toEqual([]);

    const importedFilters = irisGridUtils.hydrateAdvancedFilters(
      table.columns,
      exportedFilters,
      'America/New_York'
    );
    expect(importedFilters).toEqual(filters);
  });

  it('exports advanced filters', () => {
    const table = makeTable();
    const column = 7;
    const filter = irisGridTestUtils.makeFilter();
    const options = {
      filterItems: [{ selectedType: '', value: '', key: 0 }],
      filterOperators: [],
      invertSelection: false,
      selectedValues: ['Arca', 'Bats'],
    };
    const filters = new Map([[column, { filter, options }]]);

    const exportedFilters = irisGridUtils.dehydrateAdvancedFilters(
      table.columns,
      filters as Map<number, AdvancedFilter>
    );
    expect(exportedFilters).toEqual([
      [column, expect.objectContaining({ options })],
    ]);

    const importedFilters = irisGridUtils.hydrateAdvancedFilters(
      table.columns,
      exportedFilters,
      'America/New_York'
    );
    expect(importedFilters).toEqual(
      new Map([
        [
          column,
          expect.objectContaining({
            options,
            filter: expect.objectContaining({}),
          }),
        ],
      ])
    );
  });
});

describe('setAdvancedFilterInMap', () => {
  const options = {
    filterItems: [{ selectedType: 'eq', value: 'a' }],
    filterOperators: [],
    invertSelection: true,
    selectedValues: [],
  };

  it('returns the same map when the options already match', () => {
    const filters = new Map([
      [0, { filter: irisGridTestUtils.makeFilter(), options }],
    ]);

    const result = IrisGridUtils.setAdvancedFilterInMap(
      filters,
      0,
      irisGridTestUtils.makeFilter(),
      { ...options, filterItems: [{ selectedType: 'eq', value: 'a' }] }
    );

    expect(result).toBe(filters);
  });

  it('returns the same map when clearing a column with no filter', () => {
    const filters = new Map();

    expect(
      IrisGridUtils.setAdvancedFilterInMap(filters, 0, null, options)
    ).toBe(filters);
  });

  it('replaces an entry whose condition failed to hydrate', () => {
    const filters = new Map([[0, { filter: null, options }]]);
    const filter = irisGridTestUtils.makeFilter();

    const result = IrisGridUtils.setAdvancedFilterInMap(
      filters,
      0,
      filter,
      options
    );

    expect(result).not.toBe(filters);
    expect(result.get(0)?.filter).toBe(filter);
  });

  it('sets and clears a filter without mutating the input', () => {
    const filters = new Map();
    const filter = irisGridTestUtils.makeFilter();

    const set = IrisGridUtils.setAdvancedFilterInMap(
      filters,
      0,
      filter,
      options
    );
    const cleared = IrisGridUtils.setAdvancedFilterInMap(set, 0, null, options);

    expect(filters.size).toBe(0);
    expect(set.get(0)).toEqual({ filter, options });
    expect(cleared.size).toBe(0);
  });
});

describe('sort exporting/importing', () => {
  it('exports/imports empty sort', () => {
    const sort = [];
    const table = irisGridTestUtils.makeTable({ sort });
    const exportedSort = IrisGridUtils.dehydrateSort(sort);
    expect(exportedSort).toEqual([]);

    const importedSort = irisGridUtils.hydrateSort(table.columns, exportedSort);
    expect(importedSort).toEqual(sort);
  });

  it('should export (dehydrate) sorts', () => {
    const columns = irisGridTestUtils.makeColumns(10, 'name_');
    const sort = [columns[3].sort(), columns[7].sort().abs().desc()];
    const dehydratedSorts = IrisGridUtils.dehydrateSort(sort);

    expect(dehydratedSorts).toEqual<DehydratedSort[]>([
      { column: columns[3].name, isAbs: false, direction: 'ASC' },
      { column: columns[7].name, isAbs: true, direction: 'DESC' },
    ]);
  });

  describe('should import (hydrate) sorts', () => {
    const columns = irisGridTestUtils.makeColumns(10, 'name_');
    const sort = [columns[3].sort(), columns[7].sort().abs().desc()];
    const table = irisGridTestUtils.makeTable({ columns, sort });

    const dehydratedSorts = IrisGridUtils.dehydrateSort(sort);

    // Map `column` to a number to represent our LegacyDehydratedSort
    const legacyDehydratedSorts: LegacyDehydratedSort[] = dehydratedSorts.map(
      ({ column, ...rest }) => ({
        column: Number(column.split('_')[1]),
        ...rest,
      })
    );

    it.each([
      ['current', dehydratedSorts],
      ['legacy', legacyDehydratedSorts],
    ])('%s', (_label, sorts) => {
      const importedSort = irisGridUtils.hydrateSort(table.columns, sorts);

      expect(importedSort).toEqual([
        expect.objectContaining({
          column: expect.objectContaining({
            name: columns[3].name,
          }),
          isAbs: false,
          direction: 'ASC',
        }),
        expect.objectContaining({
          column: expect.objectContaining({
            name: columns[7].name,
          }),
          isAbs: true,
          direction: 'DESC',
        }),
      ]);
    });
  });
});

describe('pendingDataMap hydration/dehydration', () => {
  it('dehydrates/hydrates empty map', () => {
    const pendingDataMap = new Map();
    const columns = irisGridTestUtils.makeColumns(10, 'name_');
    const dehydratedMap = irisGridUtils.dehydratePendingDataMap(
      columns,
      pendingDataMap
    );
    expect(dehydratedMap).toEqual([]);

    const hydratedMap = irisGridUtils.hydratePendingDataMap(
      columns,
      dehydratedMap
    );
    expect(hydratedMap.size).toBe(0);
  });

  it('dehydrates/hydrates pending data', () => {
    const pendingDataMap = new Map([
      [
        1,
        {
          data: new Map([
            [3, { value: 'Foo' }],
            [4, { value: 'Bar' }],
          ]),
        },
      ],
      [
        10,
        {
          data: new Map([[7, { value: 'Baz' }]]),
        },
      ],
    ]);
    const columns = irisGridTestUtils.makeColumns(10, 'name_');
    const dehydratedMap = irisGridUtils.dehydratePendingDataMap(
      columns,
      pendingDataMap
    );
    expect(dehydratedMap).toEqual([
      [
        1,
        expect.objectContaining({
          data: [
            ['name_3', 'Foo'],
            ['name_4', 'Bar'],
          ],
        }),
      ],
      [
        10,
        expect.objectContaining({
          data: [['name_7', 'Baz']],
        }),
      ],
    ]);

    const hydratedMap = irisGridUtils.hydratePendingDataMap(
      columns,
      dehydratedMap
    );
    expect(hydratedMap.size).toBe(2);
    expect(hydratedMap.get(1)?.data.size).toBe(2);
    expect(hydratedMap.get(1)?.data.get(3)).toEqual(
      expect.objectContaining({ value: 'Foo' })
    );
    expect(hydratedMap.get(1)?.data.get(4)).toEqual(
      expect.objectContaining({ value: 'Bar' })
    );
    expect(hydratedMap.get(10)?.data.size).toBe(1);
    expect(hydratedMap.get(10)?.data.get(7)).toEqual(
      expect.objectContaining({ value: 'Baz' })
    );
  });
});

describe('remove columns in moved columns', () => {
  it('delete the move when the move origin column is removed', () => {
    const table = makeTable();
    let movedColumns: MoveOperation[] = [];
    movedColumns = GridUtils.moveItem(3, 0, movedColumns); // move column '3' to '0'
    const newMovedColumns = IrisGridUtils.removeColumnFromMovedColumns(
      table.columns,
      movedColumns,
      ['name_3']
    );
    expect(newMovedColumns).toEqual([]);
  });

  it('alter move origin when a column is removed', () => {
    const table = makeTable();
    let movedColumns: MoveOperation[] = [];
    movedColumns = GridUtils.moveItem(4, 1, movedColumns); // move column '4' to '1'
    const newMovedColumns = IrisGridUtils.removeColumnFromMovedColumns(
      table.columns,
      movedColumns,
      ['name_3']
    );
    expect(newMovedColumns).toEqual(GridUtils.moveItem(3, 1, [])); // new move should be {from: 3, to: 1}
  });

  it('delete the move when the move origin column is removed & alter move origin when a column is removed', () => {
    const table = makeTable();
    let movedColumns: MoveOperation[] = [];
    movedColumns = GridUtils.moveItem(3, 0, movedColumns); // move column '3' to '0', columns should be [3,0,1,2,4,5,...] after the move;
    movedColumns = GridUtils.moveItem(4, 1, movedColumns); // move column '4' to '1', columns should be [3,4,1,2,5,...] after the move;
    const newMovedColumns = IrisGridUtils.removeColumnFromMovedColumns(
      table.columns,
      movedColumns,
      ['name_3']
    );
    // columns' original state should be [0,1,2,4,5,...] after '3' is removed;
    // columns after move should be [4,0,1,2,5,...]; after columns '3' is removed;
    // move {from: 3, to: 0} is deleted because it is origin column is removed,
    // move {from: 4, to: 1 } is changed into {from: 3, to: 0};
    expect(newMovedColumns).toEqual(GridUtils.moveItem(3, 0, []));
  });

  it('delete the move when the origin and destination column is the same after the removal of a column', () => {
    const table = makeTable();
    let movedColumns: MoveOperation[] = [];
    movedColumns = GridUtils.moveItem(3, 4, movedColumns); // move a column from 3 to 4
    const newMovedColumns = IrisGridUtils.removeColumnFromMovedColumns(
      table.columns,
      movedColumns,
      ['name_4']
    );
    // column for is removed, the moved column moved back to it's original place, so delete the move
    expect(newMovedColumns).toEqual([]);
  });

  it('remove multiple columns - 1', () => {
    const table = makeTable();
    let movedColumns: MoveOperation[] = [];
    movedColumns = GridUtils.moveItem(4, 1, movedColumns); // move column '4' to '1', columns should be [0,4,1,2,3,5,...] after the move;
    const newMovedColumns = IrisGridUtils.removeColumnFromMovedColumns(
      table.columns,
      movedColumns,
      ['name_2', 'name_3']
    );
    // columns' original state should be [0,1,4,5,...] after '2' & '3' are removed;
    // columns after move should be [0,1,4,5,...]; after columns '2' & '3' are removed;
    // move {from: 4, to: 1 } is changed into {from: 2, to: 1};
    expect(newMovedColumns).toEqual(GridUtils.moveItem(2, 1, []));
  });

  it('remove multiple columns - 2', () => {
    const table = makeTable();
    let movedColumns: MoveOperation[] = [];
    movedColumns = GridUtils.moveItem(1, 4, movedColumns); // move column '1' to '4', columns should be [0,2,3,1,4,5,...] after the move;
    const newMovedColumns = IrisGridUtils.removeColumnFromMovedColumns(
      table.columns,
      movedColumns,
      ['name_2', 'name_3']
    );
    // columns' original state should be [0,1,4,5,...] after '2' & '3' are removed;
    // columns after move should be [0,4,1,5,...]; after columns '2' & '3' are removed;
    // move {from: 1, to: 4 } is changed into {from: 1, to: 2};
    expect(newMovedColumns).toEqual(GridUtils.moveItem(1, 2, []));
  });

  it('remove multiple columns - 3', () => {
    const table = makeTable();
    let movedColumns: MoveOperation[] = [];
    movedColumns = GridUtils.moveItem(4, 1, movedColumns); // move column '4' to '1', columns should be [0,4,1,2,3,5,6,...] after the move;
    movedColumns = GridUtils.moveItem(5, 6, movedColumns); // move column '3' to '0', columns should be [0,4,1,2,3,6,5...];
    const newMovedColumns = IrisGridUtils.removeColumnFromMovedColumns(
      table.columns,
      movedColumns,
      ['name_2', 'name_3']
    );
    // columns' original state should be [0,1,4,5,6...] after '2' & '3' are removed;
    // columns after moves should be [0,4,1,6,5...]; after columns '2' & '3' are removed;
    // move {from: 4, to: 1 } is changed into {from: 2, to: 1};
    // move {from: 5, to: 6 } is changed into {from: 3, to: 4};
    let expectMovedColumns = GridUtils.moveItem(2, 1, []);
    expectMovedColumns = GridUtils.moveItem(3, 4, expectMovedColumns);
    expect(newMovedColumns).toEqual(expectMovedColumns);
  });
});

describe('removeSortsInColumns', () => {
  it('removes sort for the given column names', () => {
    const table = makeTable();
    const sort = [table.columns[2].sort(), table.columns[5].sort().desc()];
    const newSort = IrisGridUtils.removeSortsInColumns(sort, ['name_2']);
    expect(newSort).toEqual([table.columns[5].sort().desc()]);
  });
});

describe('remapFiltersToColumns', () => {
  const [a, b, c] = irisGridTestUtils.makeColumns(3, 'name_');
  const filters = new Map([
    [1, 'b'],
    [2, 'c'],
  ]);

  it('moves filters to the new index of their column', () => {
    expect(
      IrisGridUtils.remapFiltersToColumns(filters, [a, b, c], [b, c])
    ).toEqual(
      new Map([
        [0, 'b'],
        [1, 'c'],
      ])
    );
  });

  it('keeps filters on columns that did not move', () => {
    // e.g. removing a custom column that replaced `a`
    expect(
      IrisGridUtils.remapFiltersToColumns(filters, [a, b, c], [a, b, c])
    ).toEqual(filters);
  });

  it('removes filters on columns that are gone', () => {
    expect(
      IrisGridUtils.remapFiltersToColumns(filters, [a, b, c], [a, c])
    ).toEqual(new Map([[1, 'c']]));
  });
});

describe('removeMissingColumnsFromColumnHeaderGroups', () => {
  const columnNames = ['A', 'B', 'C'];
  const isColumn = (name: string) => columnNames.includes(name);

  it('keeps groups whose children all exist', () => {
    const groups = [
      { name: 'Inner', children: ['A', 'B'], color: null },
      { name: 'Outer', children: ['Inner', 'C'], color: '#fff' },
    ];
    const result = IrisGridUtils.removeMissingColumnsFromColumnHeaderGroups(
      groups,
      isColumn
    );
    expect(result).toEqual(groups);
    expect(result[0]).toBe(groups[0]);
    expect(result[1]).toBe(groups[1]);
  });

  it('removes missing children and the groups they empty', () => {
    const groups = [
      { name: 'Empty', children: ['Missing'], color: null },
      { name: 'Parent', children: ['Empty'], color: null },
      { name: 'Partial', children: ['A', 'Missing'], color: '#fff' },
      { name: 'Mixed', children: ['Empty', 'B'], color: null },
    ];
    expect(
      IrisGridUtils.removeMissingColumnsFromColumnHeaderGroups(groups, isColumn)
    ).toEqual([
      { name: 'Partial', children: ['A'], color: '#fff' },
      { name: 'Mixed', children: ['B'], color: null },
    ]);
  });

  it('removes groups that are already empty from their parents', () => {
    const groups = [
      { name: 'Empty', children: [], color: null },
      { name: 'NoChildren', color: null },
      { name: 'Parent', children: ['Empty', 'NoChildren', 'A'], color: null },
    ] as DhType.ColumnGroup[];
    expect(
      IrisGridUtils.removeMissingColumnsFromColumnHeaderGroups(groups, isColumn)
    ).toEqual([{ name: 'Parent', children: ['A'], color: null }]);
  });
});

describe('getPrevVisibleColumns', () => {
  const columns = irisGridTestUtils.makeColumns(5);
  it('returns [] for startIndex < 0', () => {
    expect(IrisGridUtils.getPrevVisibleColumns(columns, -1, 1, [], [])).toEqual(
      []
    );
  });

  it('returns [] for count === 0', () => {
    expect(IrisGridUtils.getPrevVisibleColumns(columns, 0, 0, [], [])).toEqual(
      []
    );
  });

  it('skips hidden columns', () => {
    expect(IrisGridUtils.getPrevVisibleColumns(columns, 2, 2, [], [1])).toEqual(
      [makeColumn(0), makeColumn(2)]
    );

    expect(IrisGridUtils.getPrevVisibleColumns(columns, 3, 5, [], [1])).toEqual(
      [makeColumn(0), makeColumn(2), makeColumn(3)]
    );
  });
});

describe('getNextVisibleColumns', () => {
  const columns = irisGridTestUtils.makeColumns(5);
  it('returns [] for startIndex >= columns.length', () => {
    expect(
      IrisGridUtils.getNextVisibleColumns(columns, columns.length, 1, [], [])
    ).toEqual([]);
  });

  it('returns [] for count === 0', () => {
    expect(IrisGridUtils.getNextVisibleColumns(columns, 0, 0, [], [])).toEqual(
      []
    );
  });

  it('skips hidden columns 2', () => {
    expect(IrisGridUtils.getNextVisibleColumns(columns, 1, 2, [], [2])).toEqual(
      [makeColumn(1), makeColumn(3)]
    );

    expect(IrisGridUtils.getNextVisibleColumns(columns, 1, 5, [], [2])).toEqual(
      [makeColumn(1), makeColumn(3), makeColumn(4)]
    );
  });
});

describe('columnsFromRanges', () => {
  const columns = irisGridTestUtils.makeColumns(5);

  it('returns all columns for a full row range', () => {
    expect(
      IrisGridUtils.columnsFromRanges([GridRange.makeRow(1)], columns)
    ).toEqual(columns);
  });

  it('handles ranges with one open column bound, e.g. row selection with hidden column', () => {
    const ranges = GridRange.subtractRangesFromRanges(
      [GridRange.makeRow(1)],
      [GridRange.makeColumn(2)]
    );
    expect(IrisGridUtils.columnsFromRanges(ranges, columns)).toEqual([
      columns[0],
      columns[1],
      columns[3],
      columns[4],
    ]);
  });
});

describe('validate copy ranges', () => {
  function testRanges(ranges, expectedResult = true) {
    expect(IrisGridUtils.isValidSnapshotRanges(ranges)).toBe(expectedResult);
  }
  function isValid(ranges) {
    return testRanges(ranges, true);
  }
  function isInvalid(ranges) {
    return testRanges(ranges, false);
  }
  it('returns false for empty ranges', () => {
    isInvalid([]);
  });
  it('returns true for single cells', () => {
    isValid([GridRange.makeCell(0, 0)]);
    isValid([GridRange.makeCell(10, 10)]);
  });
  it('returns true for single range', () => {
    isValid([new GridRange(0, 0, 10, 10)]);
    isValid([new GridRange(10, 10, 100, 100)]);
  });
  it('returns true for range with full column or row selection', () => {
    isValid([new GridRange(null, 10, null, 20)]);
    isValid([new GridRange(10, null, 20, null)]);
  });
  it('returns true for multiple ranges with the same start/end rows', () => {
    isValid([new GridRange(3, 5, 3, 5), new GridRange(5, 5, 6, 5)]);
    isValid([new GridRange(3, 5, 3, 10), new GridRange(5, 5, 6, 10)]);
  });
  it('returns true for multiple ranges with the same start/end columns', () => {
    isValid([new GridRange(3, 5, 3, 5), new GridRange(3, 10, 3, 12)]);
    isValid([new GridRange(3, 5, 6, 5), new GridRange(3, 10, 6, 12)]);
  });
  it('returns false for multiple ranges without the same start/end rows or columns', () => {
    isInvalid([new GridRange(3, 5, 3, 5), new GridRange(6, 8, 6, 8)]);
    isInvalid([new GridRange(3, 5, 6, 10), new GridRange(3, 12, 5, 20)]);
  });
  it('returns true for multiple ranges with multiple start/end columns and rows that match', () => {
    isValid([
      GridRange.makeCell(3, 5),
      GridRange.makeCell(5, 5),
      GridRange.makeCell(3, 3),
      GridRange.makeCell(5, 3),
    ]);
    isValid([
      new GridRange(3, 5, 3, 8),
      new GridRange(6, 5, 6, 8),
      new GridRange(3, 10, 3, 10),
      new GridRange(6, 10, 6, 10),
    ]);
  });
});

describe('changeFilterColumnNamesToIndexes', () => {
  const DEFAULT_FILTER = {};
  const columns = irisGridTestUtils.makeColumns(10, 'name_');
  it('Replaces column names with indexes', () => {
    const filters = [
      { name: 'name_1', filter: DEFAULT_FILTER },
      { name: 'name_3', filter: DEFAULT_FILTER },
      { name: 'name_5', filter: DEFAULT_FILTER },
    ];
    expect(
      IrisGridUtils.changeFilterColumnNamesToIndexes(columns, filters)
    ).toEqual([
      [1, DEFAULT_FILTER],
      [3, DEFAULT_FILTER],
      [5, DEFAULT_FILTER],
    ]);
  });

  it('Omits missing columns', () => {
    const filters = [
      { name: 'missing_1', filter: DEFAULT_FILTER },
      { name: 'name_3', filter: DEFAULT_FILTER },
      { name: 'missing_2', filter: DEFAULT_FILTER },
    ];
    expect(
      IrisGridUtils.changeFilterColumnNamesToIndexes(columns, filters)
    ).toEqual([[3, DEFAULT_FILTER]]);
  });
});

describe('combineFiltersFromList', () => {
  function createFilter(
    operator: FilterTypeValue,
    text: string,
    value: unknown,
    startColumnIndex: number
  ): FilterData {
    return { operator, text, value, startColumnIndex };
  }

  it('returns an empty string for an empty list', () => {
    expect(IrisGridUtils.combineFiltersFromList('int', [])).toEqual('');
  });

  it('disjunctively combines eq operators', () => {
    const filterList: FilterData[] = [];
    for (let i = 0; i < 3; i += 1) {
      filterList.push(createFilter('eq', `${i}`, `${i}`, i));
    }
    expect(IrisGridUtils.combineFiltersFromList('int', filterList)).toEqual(
      '0 || 1 || 2'
    );
  });

  it('conjunctively combines non-eq operators', () => {
    const filterList: FilterData[] = [];
    filterList.push(createFilter('notEq', 'foo', 'foo', 0));
    filterList.push(createFilter('contains', 'bar', 'bar', 1));
    filterList.push(createFilter('startsWith', 'baz', 'baz', 2));
    expect(IrisGridUtils.combineFiltersFromList('string', filterList)).toEqual(
      '!=foo && ~bar && baz*'
    );
  });

  it('combines eq and non-eq operators, moving all eq to the end', () => {
    const filterList: FilterData[] = [];
    filterList.push(createFilter('greaterThan', '-15', '-15', 0));
    filterList.push(createFilter('eq', '260', '260', 1));
    filterList.push(createFilter('eq', '59', '59', 2));
    filterList.push(createFilter('lessThanOrEqualTo', '0', '0', 3));
    filterList.push(createFilter('notEq', '-942', '-942', 4));
    expect(IrisGridUtils.combineFiltersFromList('int', filterList)).toEqual(
      '>-15 && <=0 && !=-942 || 260 || 59'
    );
  });

  it('orders conj. and disj. sections separately based on start column index', () => {
    const filterList: FilterData[] = [];
    filterList.push(createFilter('greaterThan', '-15', '-15', 3));
    filterList.push(createFilter('eq', '260', '260', 2));
    filterList.push(createFilter('eq', '59', '59', 0));
    filterList.push(createFilter('lessThanOrEqualTo', '0', '0', 1));
    filterList.push(createFilter('notEq', '-942', '-942', 4));
    expect(IrisGridUtils.combineFiltersFromList('int', filterList)).toEqual(
      '<=0 && >-15 && !=-942 || 59 || 260'
    );
  });

  it('handles null values correctly', () => {
    const filterList: FilterData[] = [];
    filterList.push(createFilter('greaterThan', 'null', null, 0));
    filterList.push(createFilter('eq', 'null', null, 1));
    filterList.push(createFilter('notEq', 'null', null, 2));
    expect(IrisGridUtils.combineFiltersFromList('string', filterList)).toEqual(
      '>null && !=null || =null'
    );
  });

  it('skips undefined values', () => {
    const filterList: FilterData[] = [];
    filterList.push(createFilter('endsWith', '1', '1', 0));
    filterList.push(createFilter('eq', 'null', null, 1));
    filterList.push(createFilter('notEq', 'anything', undefined, 2));
    expect(IrisGridUtils.combineFiltersFromList('string', filterList)).toEqual(
      '*1 || =null'
    );
  });

  it('returns the char character rather than Unicode value', () => {
    const filterList: FilterData[] = [];
    filterList.push(createFilter('greaterThanOrEqualTo', '105', 105, 0));
    filterList.push(createFilter('lessThan', '74', 74, 1));
    expect(IrisGridUtils.combineFiltersFromList('char', filterList)).toEqual(
      '>=i && <J'
    );
  });
});

describe('convert string to text', () => {
  it('converts null to empty string', () => {
    expect(IrisGridUtils.convertValueToText(null, 'string')).toEqual('');
  });
  it('converts empty string', () => {
    expect(IrisGridUtils.convertValueToText('', 'string')).toEqual('');
  });
  it('converts string to stri', () => {
    expect(IrisGridUtils.convertValueToText('test', 'string')).toEqual('test');
  });
  it('converts length 1 string to stri', () => {
    expect(IrisGridUtils.convertValueToText('t', 'string')).toEqual('t');
  });
  it('converts number to strin', () => {
    expect(IrisGridUtils.convertValueToText(65, 'string')).toEqual('65');
  });
});

describe('convert char to text', () => {
  it('converts number to ascii', () => {
    expect(IrisGridUtils.convertValueToText(65, 'char')).toEqual('A');
  });
  it('converts null to empty char', () => {
    expect(IrisGridUtils.convertValueToText(null, 'char')).toEqual('');
  });
});

describe('convert other column types to text', () => {
  it('converts number to string on number column', () => {
    expect(IrisGridUtils.convertValueToText(65, 'number')).toEqual('65');
  });
  it('converts null to empty string on number column', () => {
    expect(IrisGridUtils.convertValueToText(null, 'number')).toEqual('');
  });
  it('converts time correctly on datetime column', () => {
    expect(
      IrisGridUtils.convertValueToText(
        dh.i18n.DateTimeFormat.parse(
          DateUtils.FULL_DATE_FORMAT,
          '2022-02-03 02:14:59.000000000',
          dh.i18n.TimeZone.getTimeZone('NY')
        ),
        'io.deephaven.time.DateTime'
      )
    ).toEqual('2022-02-03 02:14:59.000');
  });
});

describe('dehydration methods', () => {
  it.each([
    [
      'dehydrateIrisGridPanelState',
      IrisGridUtils.dehydrateIrisGridPanelState(irisGridTestUtils.makeModel(), {
        isSelectingPartition: false,
        partitions: [],
        advancedSettings: new Map(),
      }),
    ],
    [
      'dehydrateGridState',
      IrisGridUtils.dehydrateGridState(irisGridTestUtils.makeModel(), {
        isStuckToBottom: false,
        isStuckToRight: false,
        movedRows: [],
        movedColumns: [],
      }),
    ],
    [
      'dehydrateIrisGridState',
      irisGridUtils.dehydrateIrisGridState(irisGridTestUtils.makeModel(), {
        advancedFilters: new Map(),
        partitionConfig: {
          partitions: [],
          mode: 'merged',
        },
        aggregationSettings: {
          aggregations: [],
          showOnTop: false,
        },
        customColumnFormatMap: new Map(),
        columnAlignmentMap: new Map(),
        isFilterBarShown: false,
        quickFilters: new Map(),
        customColumns: [],
        reverse: false,
        rollupConfig: {
          columns: [],
          showConstituents: false,
          showNonAggregatedColumns: false,
          includeDescriptions: true,
        },
        showSearchBar: false,
        searchValue: '',
        selectDistinctColumns: [],
        selectedSearchColumns: [],
        sorts: [],
        invertSearchColumns: false,
        pendingDataMap: new Map(),
        frozenColumns: [],
        conditionalFormats: [],
        columnHeaderGroups: [],
        metrics: {
          userColumnWidths: new Map(),
          userRowHeights: new Map(),
        } as Partial<GridMetrics>,
      }),
    ],
  ])('%s should be serializable', (_label, result) => {
    expect(
      // This makes sure the result doesn't contain undefined
      // so it can be serialized and de-serialized without changes
      // Note we're using the `deep-equal` package here for strict deep comparison, so we know if there's an undefined.
      // e.g. { foo: undefined } when stringified will be '{}', we want to catch that case
      deepEqual(result, JSON.parse(JSON.stringify(result)), { strict: true })
    ).toBe(true);
  });
});

describe('hydration methods', () => {
  const model = irisGridTestUtils.makeModel(
    irisGridTestUtils.makeTable({
      columns: irisGridTestUtils.makeColumns(5, 'name_'),
    })
  );

  it.each([
    [
      'hydrateIrisGridPanelStateV1 null partition',
      {
        isSelectingPartition: false,
        partition: null,
        advancedSettings: [],
      },
      [],
    ],
    [
      'hydrateIrisGridPanelStateV1 one selected partition',
      {
        isSelectingPartition: true,
        partition: 'a',
        advancedSettings: [],
      },
      ['a'],
    ],
    [
      'hydrateIrisGridPanelStateV2 no partition columns',
      {
        isSelectingPartition: false,
        partitions: [],
        advancedSettings: [],
      },
      [],
    ],
    [
      'hydrateIrisGridPanelStateV2 two unselected columns',
      {
        isSelectingPartition: true,
        partitions: [null, null],
        advancedSettings: [],
      },
      [null, null],
    ],
    [
      'hydrateIrisGridPanelStateV2 two selected columns',
      {
        isSelectingPartition: true,
        partitions: ['a', 'b'],
        advancedSettings: [],
      },
      ['a', 'b'],
    ],
    [
      'hydrateIrisGridPanelStateV2 mixed selection columns',
      {
        isSelectingPartition: true,
        partitions: [null, 'b', null],
        advancedSettings: [],
      },
      [null, 'b', null],
    ],
    [
      'hydrateIrisGridPanelStateV2 mixed selection columns',
      {
        isSelectingPartition: true,
        partitions: ['a', null, 'b'],
        advancedSettings: [],
      },
      ['a', null, 'b'],
    ],
  ])(
    '%s partitions and columns match',
    (_label, panelState, expectedPartitions) => {
      const result = IrisGridUtils.hydrateIrisGridPanelState(model, panelState);
      expect(result.isSelectingPartition).toBe(panelState.isSelectingPartition);
      expect(result.partitions).toEqual(expectedPartitions);
    }
  );
});

describe('colorForValue', () => {
  const mockTheme: IrisGridThemeType = {
    textColor: '#text-color',
    dateColor: '#date-color',
    positiveNumberColor: '#positive-color',
    negativeNumberColor: '#negative-color',
    zeroNumberColor: '#zero-color',
    nullStringColor: '#null-string-color',
  } as IrisGridThemeType;

  it('returns dateColor for date type columns', () => {
    const result = IrisGridUtils.colorForValue(
      mockTheme,
      'io.deephaven.time.DateTime',
      'TestColumn',
      new Date()
    );
    expect(result).toBe('#date-color');
  });

  it('returns dateColor for columns named Date', () => {
    const result = IrisGridUtils.colorForValue(
      mockTheme,
      'java.lang.String',
      'Date',
      'Fri Jun 13'
    );
    expect(result).toBe('#date-color');
  });

  it('returns positiveNumberColor for positive numbers', () => {
    const result = IrisGridUtils.colorForValue(
      mockTheme,
      'int',
      'TestColumn',
      42
    );
    expect(result).toBe('#positive-color');
  });

  it('returns negativeNumberColor for negative numbers', () => {
    const result = IrisGridUtils.colorForValue(
      mockTheme,
      'short',
      'TestColumn',
      -5
    );
    expect(result).toBe('#negative-color');
  });

  it('returns zeroNumberColor for zero values', () => {
    const result = IrisGridUtils.colorForValue(
      mockTheme,
      'long',
      'TestColumn',
      0
    );
    expect(result).toBe('#zero-color');
  });

  it('returns textColor as fallback', () => {
    const result = IrisGridUtils.colorForValue(
      mockTheme,
      'java.lang.String',
      'TestColumn',
      'Hello world'
    );
    expect(result).toBe('#text-color');
  });
});

describe('textAlignForValue', () => {
  it('returns center for date type columns', () => {
    expect(
      IrisGridUtils.textAlignForValue(
        'io.deephaven.time.DateTime',
        'TestColumn'
      )
    ).toBe('center');
    expect(
      IrisGridUtils.textAlignForValue('java.time.Instant', 'TestColumn')
    ).toBe('center');
  });

  it('returns center for columns named Date', () => {
    expect(IrisGridUtils.textAlignForValue('java.lang.String', 'Date')).toBe(
      'center'
    );
    expect(IrisGridUtils.textAlignForValue('int', 'Date')).toBe('center');
  });

  it('returns right for number type columns', () => {
    expect(IrisGridUtils.textAlignForValue('int', 'TestColumn')).toBe('right');
    expect(IrisGridUtils.textAlignForValue('double', 'TestColumn')).toBe(
      'right'
    );
    expect(IrisGridUtils.textAlignForValue('long', 'TestColumn')).toBe('right');
    expect(IrisGridUtils.textAlignForValue('float', 'TestColumn')).toBe(
      'right'
    );
  });

  it('returns left as fallback', () => {
    expect(
      IrisGridUtils.textAlignForValue('java.lang.String', 'TestColumn')
    ).toBe('left');
    expect(IrisGridUtils.textAlignForValue('char', 'TestColumn')).toBe('left');
  });
});

describe('user column widths persistence by name', () => {
  it('preserves widths for columns absent from the current model across a dehydrate/hydrate/dehydrate round-trip', () => {
    // Original (un-rolled-up) model has 5 columns named name_0..name_4.
    const originalColumns = irisGridTestUtils.makeColumns(5, 'name_');
    const originalModel = irisGridTestUtils.makeModel(
      irisGridTestUtils.makeTable({ columns: originalColumns })
    );

    // Current model is a "rolled-up" subset that only includes name_0 (the
    // group-by column). The other four columns are absent from the model.
    const currentColumns = [originalColumns[0]];
    const currentModel = irisGridTestUtils.makeModel(
      irisGridTestUtils.makeTable({ columns: currentColumns })
    );

    // Metric calculator carries widths for columns that aren't in the current
    // model — e.g. name_2 was hidden by the user before the rollup.
    const metricCalculator = new IrisGridMetricCalculator({
      userColumnWidthsByName: new Map([['name_2', 0]]),
    });

    // First dehydrate against the current (rolled-up) model.
    const firstDehydrated = irisGridUtils.dehydrateIrisGridState(currentModel, {
      advancedFilters: new Map(),
      aggregationSettings: { aggregations: [], showOnTop: false },
      customColumnFormatMap: new Map(),
      columnAlignmentMap: new Map(),
      isFilterBarShown: false,
      quickFilters: new Map(),
      customColumns: [],
      reverse: false,
      rollupConfig: undefined,
      showSearchBar: false,
      searchValue: '',
      selectDistinctColumns: [],
      selectedSearchColumns: [],
      sorts: [],
      invertSearchColumns: false,
      pendingDataMap: new Map(),
      frozenColumns: [],
      conditionalFormats: [],
      columnHeaderGroups: [],
      partitionConfig: undefined,
      metricCalculator,
      metrics: {
        userColumnWidths: new Map(),
        userRowHeights: new Map(),
      } as Partial<GridMetrics>,
    });

    expect(firstDehydrated.userColumnWidths).toEqual([['name_2', 0]]);

    // Hydrate against the current (rolled-up) model. The by-name map should
    // preserve the entry even though name_2 is absent from currentModel.
    const hydrated = irisGridUtils.hydrateIrisGridState(currentModel, {
      ...firstDehydrated,
      userColumnWidths: firstDehydrated.userColumnWidths,
    });
    expect(hydrated.userColumnWidthsByName.get('name_2')).toBe(0);
    expect(hydrated.userColumnWidths.size).toBe(0);

    // Re-seed the metric calculator with the hydrated by-name map (this
    // simulates IrisGrid passing `userColumnWidthsByName` through to its
    // metric calculator constructor) and dehydrate again.
    const reseeded = new IrisGridMetricCalculator({
      userColumnWidthsByName: hydrated.userColumnWidthsByName,
    });
    const secondDehydrated = irisGridUtils.dehydrateIrisGridState(
      currentModel,
      {
        ...hydrated,
        metricCalculator: reseeded,
        metrics: {
          userColumnWidths: new Map(),
          userRowHeights: new Map(),
        } as Partial<GridMetrics>,
      }
    );

    // The entry for name_2 must survive the second save.
    expect(secondDehydrated.userColumnWidths).toEqual([['name_2', 0]]);

    // After removing the rollup (model swap back to originalColumns),
    // hydrating against the original model yields a by-index map with the
    // hidden width re-applied to name_2.
    const restored = irisGridUtils.hydrateIrisGridState(
      originalModel,
      secondDehydrated
    );
    expect(restored.userColumnWidthsByName.get('name_2')).toBe(0);
    expect(restored.userColumnWidths.get(2)).toBe(0);
  });
});

describe('column header groups hydration', () => {
  it('drops saved group children the model no longer has', () => {
    const model = irisGridTestUtils.makeModel(
      irisGridTestUtils.makeTable({
        columns: irisGridTestUtils.makeColumns(3, 'name_'),
      })
    );

    const { columnHeaderGroups } = irisGridUtils.hydrateIrisGridState(model, {
      columnHeaderGroups: [
        { name: 'Kept', children: ['name_0', 'Removed'], color: null },
        { name: 'Gone', children: ['Removed'], color: null },
      ],
    });

    expect(
      columnHeaderGroups.map(({ name, children }) => ({ name, children }))
    ).toEqual([{ name: 'Kept', children: ['name_0'] }]);
  });

  it('drops saved groups that are empty from their parents', () => {
    const model = irisGridTestUtils.makeModel(
      irisGridTestUtils.makeTable({
        columns: irisGridTestUtils.makeColumns(3, 'name_'),
      })
    );

    const { columnHeaderGroups } = irisGridUtils.hydrateIrisGridState(model, {
      columnHeaderGroups: [
        { name: 'Empty', children: [], color: null },
        { name: 'Parent', children: ['Empty', 'name_0'], color: null },
      ],
    });

    expect(
      columnHeaderGroups.map(({ name, children }) => ({ name, children }))
    ).toEqual([{ name: 'Parent', children: ['name_0'] }]);
  });
});

describe('totals config helpers', () => {
  // makeColumns uses DEFAULT_TYPE (java.lang.String), so COUNT / FIRST / MIN
  // are all valid operations against these columns.
  const columns = irisGridTestUtils.makeColumns(3, 'name_');

  function makeAggregation(
    operation: AggregationOperation,
    selected: readonly string[],
    invert = false
  ): Aggregation {
    return { operation, selected, invert };
  }

  describe('getOperationOrder', () => {
    it('maps aggregations to their operations in order', () => {
      expect(
        IrisGridUtils.getOperationOrder([
          makeAggregation(AggregationOperation.COUNT, ['name_0']),
          makeAggregation(AggregationOperation.FIRST, ['name_1']),
        ])
      ).toEqual([AggregationOperation.COUNT, AggregationOperation.FIRST]);
    });

    it('returns an empty array for no aggregations', () => {
      expect(IrisGridUtils.getOperationOrder([])).toEqual([]);
    });
  });

  describe('getOperationMap', () => {
    it('builds a per-column map of operations', () => {
      const operationMap = IrisGridUtils.getOperationMap(columns, [
        makeAggregation(AggregationOperation.COUNT, ['name_0']),
        makeAggregation(AggregationOperation.FIRST, ['name_0', 'name_1']),
      ]);
      expect(operationMap).toEqual({
        name_0: [AggregationOperation.COUNT, AggregationOperation.FIRST],
        name_1: [AggregationOperation.FIRST],
      });
    });

    it('inverts selection when invert is set', () => {
      const operationMap = IrisGridUtils.getOperationMap(columns, [
        makeAggregation(AggregationOperation.COUNT, ['name_0'], true),
      ]);
      // invert excludes name_0, leaving the other two columns
      expect(operationMap).toEqual({
        name_1: [AggregationOperation.COUNT],
        name_2: [AggregationOperation.COUNT],
      });
    });

    it('returns an empty map when nothing is selected', () => {
      expect(
        IrisGridUtils.getOperationMap(columns, [
          makeAggregation(AggregationOperation.COUNT, []),
        ])
      ).toEqual({});
    });
  });

  describe('getModelTotalsConfig', () => {
    const aggregationSettings = {
      aggregations: [makeAggregation(AggregationOperation.COUNT, ['name_0'])],
      showOnTop: false,
    };

    it('returns a totals config when aggregations are active and no rollup', () => {
      const config = IrisGridUtils.getModelTotalsConfig(
        columns,
        undefined,
        aggregationSettings
      );
      expect(config).toEqual({
        operationMap: { name_0: [AggregationOperation.COUNT] },
        operationOrder: [AggregationOperation.COUNT],
        showOnTop: false,
        compactLayout: false,
        labelStyle: 'full',
        defaultOperation: AggregationOperation.SKIP,
      });
    });

    it('returns null when a rollup with grouping columns is active', () => {
      expect(
        IrisGridUtils.getModelTotalsConfig(
          columns,
          { columns: ['name_0'] },
          aggregationSettings
        )
      ).toBeNull();
    });

    it('returns a config when the rollup has no grouping columns', () => {
      const config = IrisGridUtils.getModelTotalsConfig(
        columns,
        { columns: [] },
        aggregationSettings
      );
      expect(config).not.toBeNull();
    });

    it('returns null when there are no selected/inverted aggregations', () => {
      expect(
        IrisGridUtils.getModelTotalsConfig(columns, undefined, {
          aggregations: [makeAggregation(AggregationOperation.COUNT, [])],
          showOnTop: false,
        })
      ).toBeNull();
    });

    it('keeps an inverted aggregation even with empty selection', () => {
      const config = IrisGridUtils.getModelTotalsConfig(columns, undefined, {
        aggregations: [makeAggregation(AggregationOperation.COUNT, [], true)],
        showOnTop: true,
      });
      expect(config).not.toBeNull();
      expect(config?.showOnTop).toBe(true);
    });
  });
});

const EMPTY_CONFIG = {
  advancedFilters: new Map(),
  aggregationSettings: { aggregations: [], showOnTop: false },
  conditionalFormats: [],
  customColumns: [],
  quickFilters: new Map(),
  reverse: false,
  rollupConfig: undefined,
  searchFilter: undefined,
  selectDistinctColumns: [],
  sorts: [],
};

describe('isEmptyConfig', () => {
  it('returns true for an all-empty config', () => {
    expect(IrisGridUtils.isEmptyConfig(EMPTY_CONFIG)).toBe(true);
  });

  it('returns false for a non-empty config', () => {
    const nonEmptyOverrides = [
      { advancedFilters: new Map([[0, {} as never]]) },
      {
        aggregationSettings: {
          aggregations: [{} as never],
          showOnTop: false,
        },
      },
      { conditionalFormats: [{} as never] },
      { customColumns: ['col=1'] },
      { quickFilters: new Map([[0, {} as never]]) },
      { reverse: true },
      {
        rollupConfig: {
          columns: [],
          showConstituents: false,
          showNonAggregatedColumns: false,
          includeDescriptions: true as const,
        },
      },
      { searchFilter: {} as never },
      { selectDistinctColumns: ['col'] },
      { sorts: [{} as never] },
    ];
    nonEmptyOverrides.forEach(overrides => {
      expect(
        IrisGridUtils.isEmptyConfig({ ...EMPTY_CONFIG, ...overrides })
      ).toBe(false);
    });
  });
});

describe('migrateConditionalFormattingRule', () => {
  const column = { name: 'ColA', type: 'int' };
  const style = { type: FormatStyleType.POSITIVE };

  it('migrates an old CONDITIONAL rule', () => {
    const oldRule = {
      type: FormatterType.CONDITIONAL,
      config: {
        column,
        condition: StringCondition.IS_EXACTLY,
        value: 'foo',
        style,
      },
    } as unknown as SidebarFormattingRule;

    expect(IrisGridUtils.migrateConditionalFormattingRule(oldRule)).toEqual({
      type: FormatterType.CONDITIONAL,
      config: {
        condition: StringCondition.IS_EXACTLY,
        style,
        leftHandValue: column,
        formattedColumns: [column],
        rightHandValue: 'foo',
      },
    });
  });

  it('migrates an old ROWS rule setting formattedColumns to empty array', () => {
    const oldRule = {
      type: FormatterType.ROWS,
      config: {
        column,
        condition: StringCondition.IS_EXACTLY,
        value: 'bar',
        style,
      },
    } as unknown as SidebarFormattingRule;

    expect(IrisGridUtils.migrateConditionalFormattingRule(oldRule)).toEqual({
      type: FormatterType.ROWS,
      config: {
        condition: StringCondition.IS_EXACTLY,
        style,
        leftHandValue: column,
        formattedColumns: [],
        rightHandValue: 'bar',
      },
    });
  });

  it('migrates an old rule that has no value', () => {
    const oldRule = {
      type: FormatterType.CONDITIONAL,
      config: {
        column,
        condition: StringCondition.IS_NULL,
        style,
      },
    } as unknown as SidebarFormattingRule;

    expect(IrisGridUtils.migrateConditionalFormattingRule(oldRule)).toEqual({
      type: FormatterType.CONDITIONAL,
      config: {
        condition: StringCondition.IS_NULL,
        style,
        leftHandValue: column,
        formattedColumns: [column],
        rightHandValue: undefined,
      },
    });
  });

  it('returns a new-format rule unchanged (same reference)', () => {
    const newRule: SidebarFormattingRule = {
      type: FormatterType.CONDITIONAL,
      config: {
        leftHandValue: column,
        formattedColumns: [column],
        condition: StringCondition.IS_EXACTLY,
        rightHandValue: 'baz',
        style,
      },
    };

    const result = IrisGridUtils.migrateConditionalFormattingRule(newRule);
    expect(result).toBe(newRule);
    expect(result).toEqual({
      type: FormatterType.CONDITIONAL,
      config: {
        leftHandValue: column,
        formattedColumns: [column],
        condition: StringCondition.IS_EXACTLY,
        rightHandValue: 'baz',
        style,
      },
    });
  });
});

/**
 * Pins the frozen default values. Stored state omits any value equal to its
 * default, so these define what a missing key means in data already saved.
 *
 * - Adding a key is safe.
 * - Never change a value: every stored state that omitted the key would load
 *   with the new value.
 * - Only remove a key when the property itself is no longer saved or read.
 *   Otherwise stored state that omitted it would load without it.
 *
 * Values are written as literals (including the advanced settings keys) so
 * that renaming an enum value is also caught.
 */
describe('frozen state defaults', () => {
  it('has not changed IRIS_GRID_STATE_DEFAULTS', () => {
    expect(IRIS_GRID_STATE_DEFAULTS).toEqual({
      advancedFilters: [],
      aggregationSettings: { aggregations: [], showOnTop: false },
      customColumnFormatMap: [],
      columnAlignmentMap: [],
      isFilterBarShown: false,
      quickFilters: [],
      sorts: [],
      userColumnWidths: [],
      userRowHeights: [],
      customColumns: [],
      conditionalFormats: [],
      reverse: false,
      showSearchBar: false,
      searchValue: '',
      selectDistinctColumns: [],
      selectedSearchColumns: [],
      invertSearchColumns: true,
      pendingDataMap: [],
    });
  });

  it('has not changed GRID_STATE_DEFAULTS', () => {
    expect(GRID_STATE_DEFAULTS).toEqual({
      isStuckToBottom: false,
      isStuckToRight: false,
      movedColumns: [],
      movedRows: [],
    });
  });

  it('has not changed IRIS_GRID_PANEL_STATE_DEFAULTS', () => {
    expect(IRIS_GRID_PANEL_STATE_DEFAULTS).toEqual({
      isSelectingPartition: false,
      partitions: [],
      advancedSettings: [
        ['filter-control-change-clears-all-filters', false],
        ['link-change-clears-all-filters', false],
      ],
    });
  });
});

describe('dehydrated state omits default values', () => {
  const model = irisGridTestUtils.makeModel(
    irisGridTestUtils.makeTable({
      columns: irisGridTestUtils.makeColumns(5, 'name_'),
    })
  );

  /** Hydrate saved IrisGrid state, then dehydrate it as IrisGrid would on save */
  function hydrateAndDehydrateIrisGridState(
    saved: DehydratedIrisGridState
  ): DehydratedIrisGridState {
    const hydrated = irisGridUtils.hydrateIrisGridState(model, saved);
    return JSON.parse(
      JSON.stringify(
        irisGridUtils.dehydrateIrisGridState(model, {
          ...hydrated,
          metrics: {
            userColumnWidths: hydrated.userColumnWidths,
            userRowHeights: hydrated.userRowHeights,
          },
        })
      )
    );
  }

  describe('IrisGrid state', () => {
    it('omits every default value of an unmodified grid', () => {
      // columnHeaderGroups has no fixed default, see IRIS_GRID_STATE_DEFAULTS
      expect(hydrateAndDehydrateIrisGridState({})).toEqual({
        columnHeaderGroups: [],
      });
    });

    it('keeps values that differ from the defaults', () => {
      const saved: DehydratedIrisGridState = {
        isFilterBarShown: true,
        quickFilters: [[1, { text: 'foo' }]],
        sorts: [{ column: 'name_0', direction: 'ASC', isAbs: false }],
        userColumnWidths: [['name_2', 150]],
        invertSearchColumns: false,
        columnHeaderGroups: [],
      };
      expect(hydrateAndDehydrateIrisGridState(saved)).toEqual(saved);
    });

    it('keeps compact totals settings', () => {
      const saved: DehydratedIrisGridState = {
        aggregationSettings: {
          aggregations: [
            { operation: AggregationOperation.SUM, selected: [], invert: true },
          ],
          showOnTop: false,
          compactLayout: true,
          labelStyle: 'symbol',
        },
        columnHeaderGroups: [],
      };
      expect(hydrateAndDehydrateIrisGridState(saved)).toEqual(saved);
    });

    it('omits compact totals settings turned back off', () => {
      const aggregationSettings = {
        aggregations: [
          { operation: AggregationOperation.SUM, selected: [], invert: true },
        ],
        showOnTop: true,
      };
      expect(
        hydrateAndDehydrateIrisGridState({
          aggregationSettings: {
            ...aggregationSettings,
            compactLayout: false,
            labelStyle: 'full',
          },
        }).aggregationSettings
      ).toEqual(aggregationSettings);
    });

    it('saves full-shape state without its default values', () => {
      const full = IrisGridUtils.restoreIrisGridStateDefaults({
        isFilterBarShown: true,
        columnHeaderGroups: [],
      });
      expect(hydrateAndDehydrateIrisGridState(full)).toEqual({
        isFilterBarShown: true,
        columnHeaderGroups: [],
      });
    });
  });

  describe('Grid state', () => {
    it('omits every default value of an unmodified grid', () => {
      expect(
        IrisGridUtils.dehydrateGridState(
          model,
          IrisGridUtils.hydrateGridState(model, {})
        )
      ).toEqual({});
    });

    it('keeps values that differ from the defaults', () => {
      expect(
        IrisGridUtils.dehydrateGridState(
          model,
          IrisGridUtils.hydrateGridState(model, { isStuckToBottom: true })
        )
      ).toEqual({ isStuckToBottom: true });
    });
  });

  describe('IrisGridPanel state', () => {
    it('omits every default value of an unmodified panel', () => {
      expect(
        IrisGridUtils.dehydrateIrisGridPanelState(
          model,
          IrisGridUtils.hydrateIrisGridPanelState(model, {})
        )
      ).toEqual({});
    });

    it('keeps values that differ from the defaults', () => {
      const advancedSettings =
        IRIS_GRID_PANEL_STATE_DEFAULTS.advancedSettings.map(
          ([key]): [AdvancedSettingsType, boolean] => [key, true]
        );
      expect(
        IrisGridUtils.dehydrateIrisGridPanelState(
          model,
          IrisGridUtils.hydrateIrisGridPanelState(model, {
            partitions: ['a'],
            advancedSettings,
          })
        )
      ).toEqual({ partitions: ['a'], advancedSettings });
    });
  });
});

describe('restore state defaults', () => {
  it('fills in every default value', () => {
    expect(IrisGridUtils.restoreIrisGridStateDefaults({})).toEqual(
      IRIS_GRID_STATE_DEFAULTS
    );
    expect(IrisGridUtils.restoreGridStateDefaults({})).toEqual(
      GRID_STATE_DEFAULTS
    );
    expect(IrisGridUtils.restoreIrisGridPanelStateDefaults({})).toEqual(
      IRIS_GRID_PANEL_STATE_DEFAULTS
    );
  });

  it('keeps values that are present and does not modify the input', () => {
    const saved = { searchValue: 'foo' };
    expect(IrisGridUtils.restoreIrisGridStateDefaults(saved).searchValue).toBe(
      'foo'
    );
    expect(saved).toEqual({ searchValue: 'foo' });
  });

  it('does not share default values between restored states', () => {
    expect(IrisGridUtils.restoreIrisGridStateDefaults({}).sorts).not.toBe(
      IrisGridUtils.restoreIrisGridStateDefaults({}).sorts
    );
  });

  it('does not add partitions to V1 IrisGridPanel state', () => {
    expect(
      IrisGridUtils.restoreIrisGridPanelStateDefaults({ partition: 'a' })
    ).toEqual({
      isSelectingPartition: false,
      partition: 'a',
      advancedSettings: IRIS_GRID_PANEL_STATE_DEFAULTS.advancedSettings,
    });
  });
});

describe('hydrating state with missing keys', () => {
  const model = irisGridTestUtils.makeModel(
    irisGridTestUtils.makeTable({
      columns: irisGridTestUtils.makeColumns(5, 'name_'),
    })
  );

  it.each(Object.keys(IRIS_GRID_STATE_DEFAULTS))(
    'hydrates IrisGrid state without %s as if it had the default',
    key => {
      const full = IrisGridUtils.restoreIrisGridStateDefaults({});
      const { [key as keyof DehydratedIrisGridState]: _omitted, ...partial } =
        full;
      expect(irisGridUtils.hydrateIrisGridState(model, partial)).toEqual(
        irisGridUtils.hydrateIrisGridState(model, full)
      );
    }
  );

  it('hydrates an empty IrisGrid state', () => {
    expect(irisGridUtils.hydrateIrisGridState(model, {})).toEqual(
      irisGridUtils.hydrateIrisGridState(
        model,
        IrisGridUtils.restoreIrisGridStateDefaults({})
      )
    );
  });

  it.each(Object.keys(GRID_STATE_DEFAULTS))(
    'hydrates Grid state without %s as if it had the default',
    key => {
      const { [key as keyof DehydratedGridState]: _omitted, ...partial } =
        GRID_STATE_DEFAULTS;
      expect(IrisGridUtils.hydrateGridState(model, partial)).toEqual(
        IrisGridUtils.hydrateGridState(model, GRID_STATE_DEFAULTS)
      );
    }
  );

  it('hydrates an empty IrisGridPanel state', () => {
    expect(IrisGridUtils.hydrateIrisGridPanelState(model, {})).toEqual(
      IrisGridUtils.hydrateIrisGridPanelState(
        model,
        IRIS_GRID_PANEL_STATE_DEFAULTS
      )
    );
  });

  it('keeps the partition of V1 IrisGridPanel state with missing keys', () => {
    expect(
      IrisGridUtils.hydrateIrisGridPanelState(model, { partition: 'a' })
        .partitions
    ).toEqual(['a']);
  });

  it('keeps values that are present', () => {
    const hydrated = irisGridUtils.hydrateIrisGridState(model, {
      isFilterBarShown: true,
      searchValue: 'foo',
      invertSearchColumns: false,
    });
    expect(hydrated.isFilterBarShown).toBe(true);
    expect(hydrated.searchValue).toBe('foo');
    expect(hydrated.invertSearchColumns).toBe(false);
    expect(hydrated.showSearchBar).toBe(false);
  });
});
