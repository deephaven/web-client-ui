import dh from '@deephaven/jsapi-shim';
import type { dh as DhType } from '@deephaven/jsapi-types';

import {
  Operator as FilterOperator,
  Type as FilterType,
  type TypeValue as FilterTypeValue,
} from '@deephaven/filters';
import { getAllMethodNames } from '@deephaven/utils';
import { TestUtils } from '@deephaven/test-utils';
import TableUtils, {
  type DataType,
  type SortDirection,
  type SortDescriptor,
} from './TableUtils';
import DateUtils from './DateUtils';
// eslint-disable-next-line import/no-relative-packages
import IrisGridTestUtils from '../../iris-grid/src/IrisGridTestUtils';
import { type ColumnName } from './Formatter';
import { createValueFilter, type FilterConditionFactory } from './FilterUtils';
import { getSize } from './ViewportDataUtils';

type Column = DhType.Column;
type CustomColumn = DhType.CustomColumn;
type DateWrapper = DhType.DateWrapper;
type FilterCondition = DhType.FilterCondition;
type FilterValue = DhType.FilterValue;
type LongWrapper = DhType.LongWrapper;
type Sort = DhType.Sort;
type Table = DhType.Table;
type TreeTable = DhType.TreeTable;

// The text filter builders are exercised for real; only createValueFilter is mocked
jest.mock('./FilterUtils', () => ({
  ...jest.requireActual('./FilterUtils'),
  createValueFilter: jest.fn(),
}));
jest.mock('./ViewportDataUtils');

const DEFAULT_TIME_ZONE_ID = 'America/New_York';
const EXPECT_TIME_ZONE_PARAM = expect.objectContaining({
  id: DEFAULT_TIME_ZONE_ID,
});
const tableUtils = new TableUtils(dh);
const irisGridTestUtils = new IrisGridTestUtils(dh);

const { asMock, createMockProxy } = TestUtils;

/**
 * Sends a mock event to the last registered event handler with the given event
 * type.
 */
function sendEventToLastRegisteredHandler(table: Table, eventType: string) {
  const event = createMockProxy<CustomEvent>({});

  const lastRegisteredEventListener = TestUtils.findLastCall(
    table.addEventListener,
    ([et]) => et === eventType
  )?.[1];

  lastRegisteredEventListener?.(event);
}

function makeColumns(count = 5): Column[] {
  const columns: Column[] = [];

  for (let i = 0; i < count; i += 1) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const column = new (dh as any).Column({ index: i, name: `${i}` });
    columns.push(column);
  }

  return columns;
}

type MockFilterCondition = Record<'not' | 'and' | 'or', jest.Mock>;

function makeFilterCondition(type = ''): MockFilterCondition {
  return {
    not: jest.fn(() => makeFilterCondition(`${type}.${FilterType.eq}`)),
    and: jest.fn(() => makeFilterCondition(`${type}.${FilterType.eq}`)),
    or: jest.fn(() => makeFilterCondition(`${type}.${FilterType.eq}`)),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  expect.hasAssertions();
});

describe('constructor', () => {
  const classMethodNames = getAllMethodNames(new TableUtils(dh), false);

  it.each(classMethodNames)(
    'should bind all non-static methods in constructor: %s',
    methodName => {
      const instance = new TableUtils(dh);
      expect(instance[methodName]).toBeInstanceOf(Function);
      expect(instance[methodName]).not.toBe(TableUtils.prototype[methodName]);
    }
  );
});

describe('applyCustomColumns', () => {
  const table = createMockProxy<Table>({});
  const columns = [createMockProxy<CustomColumn>({})];

  it.each([undefined, 400])(
    'should call table.applyCustomColumns and wait for dh.Table.EVENT_CUSTOMCOLUMNSCHANGED event: %s',
    timeout => {
      const executeAndWaitForEvent = jest.spyOn(
        TableUtils,
        'executeAndWaitForEvent'
      );

      tableUtils.applyCustomColumns(table, columns, timeout);

      expect(TableUtils.executeAndWaitForEvent).toHaveBeenCalledWith(
        expect.any(Function),
        table,
        dh.Table.EVENT_CUSTOMCOLUMNSCHANGED,
        timeout ?? TableUtils.APPLY_TABLE_CHANGE_TIMEOUT_MS
      );

      const exec = executeAndWaitForEvent.mock.lastCall?.[0];
      exec?.(table);
      expect(table.applyCustomColumns).toHaveBeenCalledWith(columns);
    }
  );
});

describe('applyFilter', () => {
  const table = createMockProxy<Table>({});
  const filters = [createMockProxy<FilterCondition>({})];

  it.each([undefined, 400])(
    'should call table.applyFilter and wait for dh.Table.EVENT_FILTERCHANGED event: %s',
    timeout => {
      const executeAndWaitForEvent = jest.spyOn(
        TableUtils,
        'executeAndWaitForEvent'
      );

      tableUtils.applyFilter(table, filters, timeout);

      expect(TableUtils.executeAndWaitForEvent).toHaveBeenCalledWith(
        expect.any(Function),
        table,
        dh.Table.EVENT_FILTERCHANGED,
        timeout ?? TableUtils.APPLY_TABLE_CHANGE_TIMEOUT_MS
      );

      const exec = executeAndWaitForEvent.mock.lastCall?.[0];
      exec?.(table);
      expect(table.applyFilter).toHaveBeenCalledWith(filters);
    }
  );
});

describe.each([undefined, 400])('applyNeverFilter - timeout: %s', timeout => {
  const column = createMockProxy<Column>({});
  const neverFilter = createMockProxy<FilterCondition>({});
  let makeNeverFilter: jest.SpyInstance<FilterCondition, [column: Column]>;

  const table = createMockProxy<Table>({
    findColumn: jest.fn().mockReturnValue(column),
  });

  beforeAll(() => {
    makeNeverFilter = jest.spyOn(tableUtils, 'makeNeverFilter');
    makeNeverFilter.mockReturnValue(neverFilter);
  });

  beforeEach(() => {
    makeNeverFilter.mockClear();
  });

  afterAll(() => {
    makeNeverFilter.mockRestore();
  });

  it.each([null, undefined])(
    'should resolve to null when not given a table: %s',
    async notTable => {
      const columnName = 'mock.column';
      const result = await tableUtils.applyNeverFilter(
        notTable,
        columnName,
        timeout
      );
      expect(result).toBeNull();
    }
  );

  it('should call TableUtils.applyFilter with a "never filter": %s', async () => {
    const applyFilter = jest
      .spyOn(tableUtils, 'applyFilter')
      .mockResolvedValue(table);

    const columnName = 'mock.column';

    const result = await tableUtils.applyNeverFilter(
      table,
      columnName,
      timeout
    );

    expect(result).toBe(table);
    expect(makeNeverFilter).toHaveBeenCalledWith(column);
    expect(applyFilter).toHaveBeenCalledWith(
      table,
      [neverFilter],
      timeout ?? TableUtils.APPLY_TABLE_CHANGE_TIMEOUT_MS
    );
  });
});

describe('applySort', () => {
  const table = createMockProxy<Table>({});
  const sorts = [createMockProxy<Sort>({})];

  it.each([undefined, 400])(
    'should call table.applySort and wait for dh.Table.EVENT_SORTCHANGED event: %s',
    timeout => {
      const executeAndWaitForEvent = jest.spyOn(
        TableUtils,
        'executeAndWaitForEvent'
      );

      tableUtils.applySort(table, sorts, timeout);

      expect(TableUtils.executeAndWaitForEvent).toHaveBeenCalledWith(
        expect.any(Function),
        table,
        dh.Table.EVENT_SORTCHANGED,
        timeout ?? TableUtils.APPLY_TABLE_CHANGE_TIMEOUT_MS
      );

      const exec = executeAndWaitForEvent.mock.lastCall?.[0];
      exec?.(table);
      expect(table.applySort).toHaveBeenCalledWith(sorts);
    }
  );
});

describe('copyTableAndApplyFilters', () => {
  const usersAndGroupsTable = createMockProxy<Table>({});
  const copyTable = createMockProxy<Table>({});
  const mockFilterCondition = {
    a: createMockProxy<FilterCondition>(),
    b: createMockProxy<FilterCondition>(),
  };
  const mockFilterConditionFactory = {
    a: jest.fn() as FilterConditionFactory,
    b: jest.fn() as FilterConditionFactory,
  };

  beforeEach(() => {
    asMock(usersAndGroupsTable.copy).mockResolvedValue(copyTable);
    asMock(mockFilterConditionFactory.a).mockReturnValue(mockFilterCondition.a);
    asMock(mockFilterConditionFactory.b).mockReturnValue(mockFilterCondition.b);
  });

  it.each([null, undefined])(
    'should return null if not given table: %s',
    async notTable => {
      expect(await TableUtils.copyTableAndApplyFilters(notTable)).toBeNull();
    }
  );

  it('should return copy of table', async () => {
    const result = await TableUtils.copyTableAndApplyFilters(
      usersAndGroupsTable
    );

    expect(usersAndGroupsTable.copy).toHaveBeenCalled();
    expect(result).toBe(copyTable);
  });

  it('should apply filters to copy of table', async () => {
    await TableUtils.copyTableAndApplyFilters(
      usersAndGroupsTable,
      mockFilterConditionFactory.a,
      mockFilterConditionFactory.b
    );

    expect(copyTable.applyFilter).toHaveBeenCalledWith([
      mockFilterCondition.a,
      mockFilterCondition.b,
    ]);
  });
});

describe.each(['asc', 'desc'] as const)(
  'createDistinctSortedColumnTable: %s',
  sortDirection => {
    const applySort = jest.spyOn(tableUtils, 'applySort');

    const distinctUserNameColSort = createMockProxy<Sort>({});

    const distinctUserNameColSortDirection = {
      asc: createMockProxy<Sort>({}),
      desc: createMockProxy<Sort>({}),
    };

    const userNameCol = createMockProxy<Column>({});
    const distinctUserNameCol = createMockProxy<Column>({});

    const copyTable = createMockProxy<Table>({});
    const derivedTable = createMockProxy<Table>({});
    const usersAndGroupsTable = createMockProxy<Table>({});

    const mockFilterCondition = {
      a: createMockProxy<FilterCondition>(),
      b: createMockProxy<FilterCondition>(),
    };
    const mockFilterConditionFactory = {
      a: jest.fn() as FilterConditionFactory,
      b: jest.fn() as FilterConditionFactory,
    };

    const columnName = 'mock.columnName';

    beforeEach(() => {
      asMock(usersAndGroupsTable.copy).mockResolvedValue(copyTable);
      asMock(copyTable.selectDistinct).mockResolvedValue(derivedTable);
      asMock(usersAndGroupsTable.selectDistinct).mockResolvedValue(
        derivedTable
      );

      asMock(usersAndGroupsTable.findColumn).mockReturnValue(userNameCol);
      asMock(copyTable.findColumn).mockReturnValue(userNameCol);

      asMock(derivedTable.findColumn).mockReturnValue(distinctUserNameCol);

      asMock(distinctUserNameCol.sort).mockReturnValue(distinctUserNameColSort);

      asMock(distinctUserNameColSort.asc).mockReturnValue(
        distinctUserNameColSortDirection.asc
      );
      asMock(distinctUserNameColSort.desc).mockReturnValue(
        distinctUserNameColSortDirection.desc
      );

      asMock(mockFilterConditionFactory.a).mockReturnValue(
        mockFilterCondition.a
      );
      asMock(mockFilterConditionFactory.b).mockReturnValue(
        mockFilterCondition.b
      );

      applySort.mockResolvedValue(derivedTable);
    });

    it('should resolve to null if given null', () => {
      expect(
        tableUtils.createDistinctSortedColumnTable(
          null,
          'mock.columnName',
          sortDirection
        )
      ).resolves.toBeNull();
    });

    it('should resolve to a new table containing distinct values for column name', async () => {
      const result = await tableUtils.createDistinctSortedColumnTable(
        usersAndGroupsTable,
        columnName,
        sortDirection
      );
      expect(result).toBe(derivedTable);
    });

    it.each([
      [[], usersAndGroupsTable],
      [[mockFilterConditionFactory.a, mockFilterConditionFactory.b], copyTable],
    ] as const)(
      'should call selectDistinct on source table',
      async (filterConditionFactories, expectedSourceTable) => {
        await tableUtils.createDistinctSortedColumnTable(
          usersAndGroupsTable,
          columnName,
          sortDirection,
          ...filterConditionFactories
        );
        expect(expectedSourceTable.findColumn).toHaveBeenCalledWith(columnName);
        expect(expectedSourceTable.selectDistinct).toHaveBeenCalledWith([
          userNameCol,
        ]);
      }
    );

    it('should not apply filters if not given filter condition factories', async () => {
      await tableUtils.createDistinctSortedColumnTable(
        usersAndGroupsTable,
        columnName,
        sortDirection
      );

      expect(usersAndGroupsTable.copy).not.toHaveBeenCalled();

      expect(copyTable.close).not.toHaveBeenCalled();
    });

    it('should filter by any given filter condition factories', async () => {
      await tableUtils.createDistinctSortedColumnTable(
        usersAndGroupsTable,
        columnName,
        sortDirection,
        mockFilterConditionFactory.a,
        mockFilterConditionFactory.b
      );

      expect(usersAndGroupsTable.copy).toHaveBeenCalled();

      expect(copyTable.applyFilter).toHaveBeenCalledWith([
        mockFilterCondition.a,
        mockFilterCondition.b,
      ]);

      expect(copyTable.close).toHaveBeenCalled();
    });

    it(`should sort distinct table by column ${sortDirection}`, async () => {
      await tableUtils.createDistinctSortedColumnTable(
        usersAndGroupsTable,
        columnName,
        sortDirection
      );

      expect(derivedTable.findColumn).toHaveBeenCalledWith(columnName);

      expect(applySort).toHaveBeenCalledWith(derivedTable, [
        distinctUserNameColSortDirection[sortDirection],
      ]);
    });
  }
);

describe('doesColumnValueExist', () => {
  const mock = {
    table: createMockProxy<Table>(),
    tableCopy: createMockProxy<Table>(),
    columnNames: ['mock.columnA', 'mock.columnB'],
    value: 'mock.value',
    filterConditionFactory: jest.fn(),
    filterCondition: createMockProxy<FilterCondition>(),
  };

  beforeEach(() => {
    mock.filterConditionFactory.mockReturnValue(mock.filterCondition);

    asMock(createValueFilter)
      .mockName('createValueFilter')
      .mockReturnValue(mock.filterConditionFactory);

    asMock(mock.table.copy)
      .mockName('table.copy')
      .mockResolvedValue(mock.tableCopy);

    asMock(getSize).mockName('getSize');
  });

  it('should resolve to null if no table given', async () => {
    const actual = await tableUtils.doesColumnValueExist(
      null,
      mock.columnNames,
      mock.value,
      true
    );

    expect(actual).toBeNull();
  });

  it.each([true, false])(
    'should resolve to true if value exists in given columns: isCaseSensitive:%s',
    async isCaseSensitive => {
      asMock(getSize).mockReturnValue(1);

      const actual = await tableUtils.doesColumnValueExist(
        mock.table,
        mock.columnNames,
        mock.value,
        isCaseSensitive
      );

      expect(createValueFilter).toHaveBeenCalledWith(
        tableUtils,
        mock.columnNames,
        mock.value,
        isCaseSensitive ? 'eq' : 'eqIgnoreCase'
      );

      expect(tableUtils.applyFilter).toHaveBeenCalledWith(mock.tableCopy, [
        mock.filterCondition,
      ]);

      expect(actual).toBeTruthy();
    }
  );

  it('should close internal table copy', async () => {
    const result = tableUtils.doesColumnValueExist(
      mock.table,
      mock.columnNames,
      mock.value,
      true
    );

    expect(mock.tableCopy.close).not.toHaveBeenCalled();

    await result;

    expect(mock.tableCopy.close).toHaveBeenCalled();
  });
});

describe('executeAndWaitForEvent', () => {
  const table = createMockProxy<Table>({
    addEventListener: jest.fn(() => jest.fn()),
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([null, undefined])(
    'should resolve to null if given null or undefined: %s',
    async notTable => {
      const exec = jest.fn();
      const actual = await TableUtils.executeAndWaitForEvent(
        exec,
        notTable,
        'mock.event'
      );

      expect(actual).toBeNull();
      expect(exec).not.toHaveBeenCalled();
    }
  );

  it.each(['mock.eventA', 'mock.eventB'])(
    'should call execute callback and wait for next `eventType` event: %s',
    async eventType => {
      const exec = jest.fn();
      const tablePromise = TableUtils.executeAndWaitForEvent(
        exec,
        table,
        eventType
      );

      expect(exec).toHaveBeenCalledWith(table);

      sendEventToLastRegisteredHandler(table, eventType);

      const result = await tablePromise;

      expect(result).toBe(table);
    }
  );

  it.each(['mock.eventA', 'mock.eventB'])(
    'should execute callback and reject promise if event timeout expires: %s',
    async eventType => {
      jest.useFakeTimers();

      const exec = jest.fn();
      const timeout = 3000;
      const tablePromise = TableUtils.executeAndWaitForEvent(
        exec,
        table,
        eventType,
        timeout
      );

      expect(exec).toHaveBeenCalledWith(table);

      jest.advanceTimersByTime(timeout);

      expect(tablePromise).rejects.toThrow(`Event "${eventType}" timed out.`);
    }
  );
});

describe('getValueType', () => {
  it.each([
    ['boolean', dh.ValueType.BOOLEAN],
    ['java.lang.Boolean', dh.ValueType.BOOLEAN],
    [TableUtils.dataType.BOOLEAN, dh.ValueType.BOOLEAN],

    ['char', dh.ValueType.STRING],
    ['java.lang.Character', dh.ValueType.STRING],
    [TableUtils.dataType.CHAR, dh.ValueType.STRING],
    ['java.lang.String', dh.ValueType.STRING],
    [TableUtils.dataType.STRING, dh.ValueType.STRING],

    ['io.deephaven.db.tables.utils.DBDateTime', dh.ValueType.DATETIME],
    ['io.deephaven.time.DateTime', dh.ValueType.DATETIME],
    ['com.illumon.iris.db.tables.utils.DBDateTime', dh.ValueType.DATETIME],
    ['java.time.Instant', dh.ValueType.DATETIME],
    ['java.time.ZonedDateTime', dh.ValueType.DATETIME],
    [TableUtils.dataType.DATETIME, dh.ValueType.DATETIME],

    ['double', dh.ValueType.NUMBER],
    ['java.lang.Double', dh.ValueType.NUMBER],
    ['float', dh.ValueType.NUMBER],
    ['java.lang.Float', dh.ValueType.NUMBER],
    [TableUtils.dataType.DECIMAL, dh.ValueType.NUMBER],

    ['int', dh.ValueType.NUMBER],
    ['java.lang.Integer', dh.ValueType.NUMBER],
    ['long', dh.ValueType.NUMBER],
    ['java.lang.Long', dh.ValueType.NUMBER],
    ['short', dh.ValueType.NUMBER],
    ['java.lang.Short', dh.ValueType.NUMBER],
    ['byte', dh.ValueType.NUMBER],
    ['java.lang.Byte', dh.ValueType.NUMBER],
    [TableUtils.dataType.INT, dh.ValueType.NUMBER],

    ['java.math.BigDecimal', dh.ValueType.STRING],
    ['java.math.BigInteger', dh.ValueType.STRING],
  ])(
    'should return the correct value type for columnType: %s, %s',
    (columnType, valueType) => {
      expect(tableUtils.getValueType(columnType)).toBe(valueType);
    }
  );
});

describe('makeFilterValue', () => {
  const mockDh = {
    FilterValue: {
      ofString: jest.fn(),
      ofNumber: jest.fn(),
    },
    LongWrapper: {
      ofString: jest.fn(),
    },
  } as unknown as typeof dh;

  const mockTableUtils = new TableUtils(mockDh);

  it.each(['char', 'java.lang.Character', 'java.lang.String'])(
    'should handle text type: %s',
    columnType => {
      const value = 'test';
      mockTableUtils.makeFilterValue(columnType, value);
      expect(mockDh.FilterValue.ofString).toHaveBeenCalledWith(value);
    }
  );

  it.each(['long', 'java.lang.Long'])(
    'should handle long type: %s',
    columnType => {
      const value = '1,000';
      mockTableUtils.makeFilterValue(columnType, value);
      expect(mockDh.LongWrapper.ofString).toHaveBeenCalledWith('1000');
    }
  );

  it.each([
    'int',
    'java.lang.Integer',
    'java.math.BigInteger',
    'short',
    'java.lang.Short',
    'byte',
    'java.lang.Byte',
    'double',
    'java.lang.Double',
    'java.math.BigDecimal',
    'float',
    'java.lang.Float',
  ])('should handle number type: %s', columnType => {
    const value = '1,234';
    mockTableUtils.makeFilterValue(columnType, value);
    expect(mockDh.FilterValue.ofNumber).toHaveBeenCalledWith('1234');
  });
});

describe('makeSearchTextFilter', () => {
  const mockTableUtils = new TableUtils(dh);
  const mockSearchText = 'mock.searchText';
  const mockTimeZone = 'mock.timeZone';

  const mockReturnedFilterCondition = createMockProxy<FilterCondition>(
    {},
    { label: 'mockReturnedFilterCondition' }
  );
  const mockNeverFilterCondition = createMockProxy<FilterCondition>(
    {},
    { label: 'mockNeverFilterCondition' }
  );
  const mockMakeFilterValue = createMockProxy<FilterValue>(
    {},
    { label: 'mockMakeFilterValue' }
  );
  const mockColumnFilterResult = createMockProxy<FilterValue>(
    {},
    { label: 'mockColumnFilterResult' }
  );
  const mockOperatorResult = createMockProxy<FilterCondition>(
    {},
    { label: 'mockOperatorResult' }
  );

  beforeEach(() => {
    jest.spyOn(mockTableUtils, 'makeQuickBooleanFilter');
    jest.spyOn(mockTableUtils, 'makeQuickDateFilterWithOperation');
    jest.spyOn(mockTableUtils, 'makeQuickNumberFilter');
    jest.spyOn(mockTableUtils, 'makeFilterValue');
    jest
      .spyOn(mockTableUtils, 'makeNeverFilter')
      .mockReturnValue(mockNeverFilterCondition);
  });

  it.each([mockReturnedFilterCondition, null])(
    'should make boolean filters: %s',
    returnedFilterCondition => {
      asMock(mockTableUtils.makeQuickBooleanFilter).mockReturnValue(
        returnedFilterCondition
      );

      const booleanColumn = createMockProxy<Column>({
        type: TableUtils.dataType.BOOLEAN,
      });

      const actual = mockTableUtils.makeSearchTextFilter(
        booleanColumn,
        mockSearchText,
        mockTimeZone
      );

      expect(mockTableUtils.makeQuickBooleanFilter).toHaveBeenCalledWith(
        booleanColumn,
        mockSearchText
      );

      if (returnedFilterCondition == null) {
        expect(actual).toBe(mockNeverFilterCondition);
      } else {
        expect(actual).toBe(returnedFilterCondition);
      }
    }
  );

  it.each(['2021-07-04T08:00:00 ET', 'invalid'])(
    'should make datetime filters: %s',
    searchText => {
      asMock(mockTableUtils.makeQuickDateFilterWithOperation).mockReturnValue(
        mockReturnedFilterCondition
      );

      const dateColumn = createMockProxy<Column>({
        type: TableUtils.dataType.DATETIME,
      });

      const actual = mockTableUtils.makeSearchTextFilter(
        dateColumn,
        searchText,
        mockTimeZone
      );

      if (searchText === 'invalid') {
        expect(actual).toBe(mockNeverFilterCondition);
      } else {
        expect(
          mockTableUtils.makeQuickDateFilterWithOperation
        ).toHaveBeenCalledWith(
          dateColumn,
          DateUtils.trimDateTimeStringTimeZone(searchText),
          'eq',
          mockTimeZone
        );
        expect(actual).toBe(mockReturnedFilterCondition);
      }
    }
  );

  it.each(['java.math.BigDecimal', 'java.math.BigInteger'])(
    'should handle big number types as string eq filters: %s',
    bigNumberType => {
      jest
        .spyOn(mockTableUtils, 'makeFilterValue')
        .mockReturnValue(mockMakeFilterValue);

      asMock(mockColumnFilterResult.eq).mockImplementation(
        () => mockOperatorResult
      );

      const bigNumberColumn = createMockProxy<Column>({
        type: bigNumberType,
        filter: () => mockColumnFilterResult,
      });

      const actual = mockTableUtils.makeSearchTextFilter(
        bigNumberColumn,
        mockSearchText,
        mockTimeZone
      );

      expect(mockTableUtils.makeFilterValue).toHaveBeenCalledWith(
        bigNumberColumn.type,
        mockSearchText
      );
      expect(bigNumberColumn.filter().eq).toHaveBeenCalledWith(
        mockMakeFilterValue
      );
      expect(actual).toBe(mockOperatorResult);
    }
  );

  it.each([
    TableUtils.dataType.CHAR,
    TableUtils.dataType.STRING,
    TableUtils.dataType.UNKNOWN,
  ])('should default to string contains filter: %s', columnType => {
    jest
      .spyOn(mockTableUtils, 'makeFilterValue')
      .mockReturnValue(mockMakeFilterValue);

    asMock(mockColumnFilterResult.containsIgnoreCase).mockImplementation(
      () => mockOperatorResult
    );

    const column = createMockProxy<Column>({
      type: columnType,
      filter: () => mockColumnFilterResult,
    });

    const actual = mockTableUtils.makeSearchTextFilter(
      column,
      mockSearchText,
      mockTimeZone
    );

    expect(mockTableUtils.makeFilterValue).toHaveBeenCalledWith(
      column.type,
      mockSearchText
    );
    expect(column.filter().containsIgnoreCase).toHaveBeenCalledWith(
      mockMakeFilterValue
    );
    expect(actual).toBe(mockOperatorResult);
  });
});

describe('toggleSortForColumn', () => {
  it('toggles sort properly', () => {
    const columns = makeColumns();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const table: Table = new (dh as any).Table({ columns });
    let sortDescriptors: SortDescriptor[] = [];

    expect(table).not.toBe(null);
    expect(table.sort.length).toBe(0);

    sortDescriptors = TableUtils.toggleSortForColumn(
      sortDescriptors,
      columns,
      0,
      true
    );
    table.applySort(irisGridTestUtils.hydrateSort(sortDescriptors, columns));
    expect(table.sort.length).toBe(1);
    expect(table.sort[0].column).toBe(columns[0]);
    expect(table.sort[0].direction).toBe(TableUtils.sortDirection.ascending);

    sortDescriptors = TableUtils.toggleSortForColumn(
      sortDescriptors,
      columns,
      3,
      true
    );
    table.applySort(irisGridTestUtils.hydrateSort(sortDescriptors, columns));
    expect(table.sort.length).toBe(2);
    expect(table.sort[0].column).toBe(columns[0]);
    expect(table.sort[0].direction).toBe(TableUtils.sortDirection.ascending);
    expect(table.sort[1].column).toBe(columns[3]);
    expect(table.sort[1].direction).toBe(TableUtils.sortDirection.ascending);

    sortDescriptors = TableUtils.toggleSortForColumn(
      sortDescriptors,
      columns,
      0,
      true
    );
    table.applySort(irisGridTestUtils.hydrateSort(sortDescriptors, columns));
    expect(table.sort.length).toBe(2);
    expect(table.sort[0].column).toBe(columns[3]);
    expect(table.sort[0].direction).toBe(TableUtils.sortDirection.ascending);
    expect(table.sort[1].column).toBe(columns[0]);
    expect(table.sort[1].direction).toBe(TableUtils.sortDirection.descending);

    sortDescriptors = TableUtils.toggleSortForColumn(
      sortDescriptors,
      columns,
      0,
      true
    );
    table.applySort(irisGridTestUtils.hydrateSort(sortDescriptors, columns));
    expect(table.sort.length).toBe(1);
    expect(table.sort[0].column).toBe(columns[3]);
    expect(table.sort[0].direction).toBe(TableUtils.sortDirection.ascending);

    sortDescriptors = TableUtils.toggleSortForColumn(
      sortDescriptors,
      columns,
      3,
      true
    );
    table.applySort(irisGridTestUtils.hydrateSort(sortDescriptors, columns));
    expect(table.sort.length).toBe(1);
    expect(table.sort[0].column).toBe(columns[3]);
    expect(table.sort[0].direction).toBe(TableUtils.sortDirection.descending);

    sortDescriptors = TableUtils.toggleSortForColumn(
      sortDescriptors,
      columns,
      3,
      true
    );
    table.applySort(irisGridTestUtils.hydrateSort(sortDescriptors, columns));

    expect(table.sort.length).toBe(0);
  });

  it('should return an empty array if columnIndex is out of range', () => {
    const columns = makeColumns();
    expect(TableUtils.toggleSortForColumn([], columns, -1)).toEqual([]);
  });

  it('handles negative columnIndex correctly', () => {
    const columns = makeColumns();
    const colBySources = makeColumns();
    colBySources.forEach((col, index) => {
      columns[-index - 1] = col;
    });

    expect(columns[-1]).toEqual(colBySources[0]);

    let sorts: SortDescriptor[] = [];
    sorts = TableUtils.toggleSortForColumn(sorts, columns, -1);

    expect(sorts).toEqual([
      expect.objectContaining({
        column: {
          name: colBySources[0].name,
          type: colBySources[0].type,
        },
        direction: 'ASC',
      }),
    ]);

    sorts = TableUtils.toggleSortForColumn(sorts, columns, -1);
    expect(sorts).toEqual([
      expect.objectContaining({
        column: {
          name: colBySources[0].name,
          type: colBySources[0].type,
        },
        direction: 'DESC',
      }),
    ]);

    sorts = TableUtils.toggleSortForColumn(sorts, columns, -1);
    expect(sorts).toEqual([]);
  });
});

describe('quick filter tests', () => {
  function makeFilter(type = ''): FilterValue {
    return {
      contains: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.contains}`)
      ),
      eq: jest.fn(() => makeFilterCondition(`${type}.${FilterType.eq}`)),
      eqIgnoreCase: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.eqIgnoreCase}`)
      ),
      notEq: jest.fn(() => makeFilterCondition(`${type}.${FilterType.notEq}`)),
      notEqIgnoreCase: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.notEqIgnoreCase}`)
      ),
      greaterThan: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.greaterThan}`)
      ),
      greaterThanOrEqualTo: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.greaterThanOrEqualTo}`)
      ),
      lessThan: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.lessThan}`)
      ),
      lessThanOrEqualTo: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.lessThanOrEqualTo}`)
      ),
      in: jest.fn(() => makeFilterCondition(`${type}.${FilterType.in}`)),
      inIgnoreCase: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.inIgnoreCase}`)
      ),
      isTrue: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.isTrue}`)
      ),
      isFalse: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.isFalse}`)
      ),
      isNull: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.isNull}`)
      ),
      invoke: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.invoke}`)
      ),
      containsIgnoreCase: jest.fn(() =>
        makeFilterCondition(`${type}.containsIgnoreCase`)
      ),
      matches: jest.fn(() => makeFilterCondition(`${type}.matches`)),
      matchesIgnoreCase: jest.fn(() =>
        makeFilterCondition(`${type}.matchesIgnoreCase`)
      ),
      notIn: jest.fn(() => makeFilterCondition(`${type}.${FilterType.notIn}`)),
      notInIgnoreCase: jest.fn(() =>
        makeFilterCondition(`${type}.${FilterType.notInIgnoreCase}`)
      ),
      type,
    } as unknown as FilterValue;
  }

  function makeFilterColumn(type = 'string'): Column {
    const filter = makeFilter();
    const column = irisGridTestUtils.makeColumn('test placeholder', type, 13);
    jest.spyOn(column, 'filter').mockReturnValue(filter);
    return column;
  }

  function mockFilterConditionReturnValue(filterToMock): MockFilterCondition {
    const expectFilterCondition = makeFilterCondition();
    filterToMock.mockReturnValueOnce(expectFilterCondition);
    return expectFilterCondition;
  }

  function testFilter(functionName, text, expectedFn, ...args) {
    const column = makeFilterColumn();
    const filter = column.filter();

    const expectedResult = makeFilterCondition();

    filter[expectedFn].mockReturnValueOnce(expectedResult);

    const result = tableUtils[functionName](column, text);

    expect(filter[expectedFn]).toHaveBeenCalledWith(...args);
    expect(result).toBe(expectedResult);
  }

  function testFilterWithType(
    functionName: string,
    text,
    expectedFn,
    type,
    ...args
  ) {
    const column = makeFilterColumn(type);
    const filter = column.filter();

    const expectedResult = makeFilterCondition();

    filter[expectedFn].mockReturnValueOnce(expectedResult);

    const result = tableUtils[functionName](column, text);

    expect(filter[expectedFn]).toHaveBeenCalledWith(...args);
    expect(result).toBe(expectedResult);
  }

  function testMultiFilter(
    columnType,
    testFunction,
    text,
    timeZone,
    expectedFilters
  ) {
    const column = makeFilterColumn(columnType);

    const columnFilter = column.filter();
    const filters: MockFilterCondition[] = [];
    const joinFilters: MockFilterCondition[] = [];
    for (let i = 0; i < expectedFilters.length; i += 1) {
      const [expectedFn, expectedOperator] = expectedFilters[i];
      const filter = makeFilterCondition();
      columnFilter[expectedFn].mockReturnValueOnce(filter);

      filters.push(filter);

      if (expectedOperator != null) {
        const joinFilter = makeFilterCondition();
        if (i > 0) {
          joinFilters[i - 1][expectedOperator].mockReturnValueOnce(joinFilter);
        } else {
          filter[expectedOperator].mockReturnValueOnce(joinFilter);
        }
        joinFilters.push(joinFilter);
      }
    }

    const result = tableUtils[testFunction](column, text, timeZone);

    for (let i = 0; i < expectedFilters.length; i += 1) {
      const [expectedFn, expectedOperator, ...args] = expectedFilters[i];
      const filter = filters[i];
      expect(columnFilter[expectedFn]).toHaveBeenCalledWith(...args);
      if (expectedOperator != null) {
        const nextFilter = filters[i + 1];
        if (i > 0) {
          expect(joinFilters[i - 1][expectedOperator]).toHaveBeenCalledWith(
            nextFilter
          );
        } else if (nextFilter != null) {
          expect(filter[expectedOperator]).toHaveBeenCalledWith(nextFilter);
        } else {
          expect(filter[expectedOperator]).toHaveBeenCalled();
        }
      }
    }

    if (joinFilters.length > 0) {
      expect(result).toBe(joinFilters[joinFilters.length - 1]);
    } else if (filters.length > 0) {
      expect(result).toBe(filters[filters.length - 1]);
    } else {
      expect(result).toBe(null);
    }
  }

  beforeEach(() => {
    // Just return the value for all these functions for now...
    dh.FilterValue = {
      ofString: value => value as FilterValue,
      ofNumber: value => value as FilterValue,
      ofBoolean: value => value as FilterValue,
    };

    dh.FilterCondition = {
      invoke: jest.fn(type => makeFilterCondition(type)),
      search: jest.fn(),
    };

    dh.i18n.DateTimeFormat.parse = (pattern, text) => {
      // Just parse out the text and pass back a date in millis
      // Real library passes back a wrapped long, but this is fine for tests
      const [year, month, day] = text
        .split('-')
        .map(value => parseInt(value, 10));
      return new Date(year, month - 1, day).getTime() as unknown as DateWrapper;
    };

    // Just return the millis value as the date wrapper for unit tests
    dh.DateWrapper.ofJsDate = date => date.getTime() as unknown as DateWrapper;
    dh.i18n.DateTimeFormat.parse = (_format, dateString) =>
      Date.parse(dateString) as unknown as DateWrapper;
  });

  describe('Escape/UnescapeQuickTextFilter', () => {
    // unescaped, escaped
    test.each([
      ['', ''],
      [' ', ' '],
      ['test', 'test'],
      ['test\\test', 'test\\test'],
      ['null\\null', 'null\\null'],
      ['\\null\\null', '\\null\\null'],
      ['=test', '\\=test'],
      ['\\test', '\\test'],
      ['null', '\\null'],
      ['NULL', '\\NULL'],
      ['\\null', '\\\\null'],
      ['\\testnull', '\\testnull'],
      ['\\nulll', '\\nulll'],
      ['\\\\null', '\\\\\\null'],
      ['=null', '\\=null'],
      ['!null', '\\!null'],
      ['!=null', '\\!=null'],
      ['*fish', '\\*fish'],
      ['=*fish', '\\=*fish'],
      ['shooting*', 'shooting\\*'],
      ['!=shooting*', '\\!=shooting*'],
      ['==', '\\=='],
      ['=', '\\='],
      ['!=', '\\!='],
      ['!~', '\\!~'],
      ['~', '\\~'],
      ['!', '\\!'],
    ])(
      'given %p, escape quick filter should return %p and vice versa',
      (unescaped, escaped) => {
        expect(TableUtils.escapeQuickTextFilter(unescaped)).toBe(escaped);
        expect(TableUtils.unescapeQuickTextFilter(escaped)).toBe(unescaped);
      }
    );

    // escape specific test cases
    test.each([
      [null, null],
      ['\\=test', '\\=test'],
      ['\\*fish', '\\*fish'],
      ['shooting\\*', 'shooting\\*'],
    ])(
      'given %p, escape quick filter should return %p',
      (testCase, expectedResult) => {
        expect(TableUtils.escapeQuickTextFilter(testCase)).toBe(expectedResult);
      }
    );

    // unescape specific test cases
    test.each([
      ['=test', '=test'],
      ['null', 'null'],
      ['*fish', '*fish'],
      ['shooting*', 'shooting*'],
      ['=', '='],
      ['==', '=='],
    ])(
      'given %p, unescape quick filter should return %p',
      (testCase, expectedResult) => {
        expect(TableUtils.unescapeQuickTextFilter(testCase)).toBe(
          expectedResult
        );
      }
    );
  });

  describe('makeQuickFilterFromComponent', () => {
    const testComponentFilter = (
      text: string | boolean | number,
      expectedFn,
      type,
      ...args
    ) => {
      testFilterWithType(
        'makeQuickFilterFromComponent',
        text,
        expectedFn,
        type,
        ...args
      );
    };

    it('should return a number filter if column type is number', () => {
      testComponentFilter('52', FilterType.eq, 'int', 52);
      testComponentFilter('!52', FilterType.notEq, 'int', 52);
      testComponentFilter('>-9', FilterType.greaterThan, 'short', -9);
    });

    it('should return a boolean filter if column type is boolean', () => {
      testComponentFilter('true', FilterType.isTrue, 'boolean');
      testComponentFilter(false, FilterType.isFalse, 'boolean');
      testComponentFilter(1, FilterType.isTrue, 'boolean');
      testComponentFilter('null', FilterType.isNull, 'java.lang.Boolean');
    });

    it('should return a date filter if column type is date', () => {
      testMultiFilter(
        'io.deephaven.time.DateTime',
        'makeQuickFilterFromComponent',
        '>2018',
        'America/New_York',
        [[FilterType.greaterThanOrEqualTo, null, new Date(2019, 0).getTime()]]
      );
      testMultiFilter(
        'io.deephaven.db.tables.utils.DBDateTime',
        'makeQuickFilterFromComponent',
        '2018-9-7',
        'America/New_York',
        [
          [
            FilterType.greaterThanOrEqualTo,
            FilterOperator.and,
            new Date(2018, 8, 7).getTime(),
          ],
          [FilterType.lessThan, null, new Date(2018, 8, 8).getTime()],
        ]
      );
    });

    it('should return a char filter if column type is char', () => {
      testComponentFilter('d', FilterType.eq, 'char', 'd');
      testComponentFilter('!c', FilterType.notEq, 'java.lang.Character', 'c');
      testComponentFilter(
        '>=c',
        FilterType.greaterThanOrEqualTo,
        'char',
        '"c"'
      );
      testComponentFilter('null', FilterType.isNull, 'char');
    });

    it('should return a text filter if column type is string', () => {
      testComponentFilter('foo', FilterType.eqIgnoreCase, 'string', 'foo');
      testComponentFilter('=foo', FilterType.eqIgnoreCase, 'string', 'foo');
      testComponentFilter('!=foo', FilterType.notEqIgnoreCase, 'string', 'foo');
      testComponentFilter('\\*foo', FilterType.eqIgnoreCase, 'string', '*foo');
      testComponentFilter(
        'fish\\*',
        FilterType.eqIgnoreCase,
        'string',
        'fish*'
      );
      testComponentFilter(
        'test*test',
        FilterType.eqIgnoreCase,
        'string',
        'test*test'
      );
    });

    it('should return a text filter for any other column type', () => {
      testComponentFilter('foo', FilterType.eqIgnoreCase, 'notatype', 'foo');
    });
  });

  describe('makeAdvancedValueFilter', () => {
    const filterTypesWithArgument: FilterTypeValue[] = [
      FilterType.eq,
      FilterType.eqIgnoreCase,
      FilterType.notEq,
      FilterType.notEqIgnoreCase,
      FilterType.greaterThan,
      FilterType.greaterThanOrEqualTo,
      FilterType.lessThan,
      FilterType.lessThanOrEqualTo,
    ];

    const filterTypesWithNoArguments: FilterTypeValue[] = [
      FilterType.isTrue,
      FilterType.isFalse,
      FilterType.isNull,
    ];

    const invalidFilterTypes: FilterTypeValue[] = [
      FilterType.in,
      FilterType.inIgnoreCase,
      FilterType.notIn,
      FilterType.notInIgnoreCase,
      FilterType.invoke,
    ];

    function testBuiltInFilter(
      type,
      operation,
      value,
      timezone,
      expectedFn,
      ...args
    ) {
      const column = makeFilterColumn(type);
      const filter = column.filter();

      const nullResult = makeFilterCondition();
      const notResult = makeFilterCondition();
      const builtInResult = makeFilterCondition();
      const expectedResult = makeFilterCondition();

      asMock(filter.isNull).mockReturnValueOnce(nullResult);

      (nullResult.not as jest.Mock).mockReturnValueOnce(notResult);

      asMock(filter[expectedFn]).mockReturnValueOnce(builtInResult);

      (notResult.and as jest.Mock).mockReturnValueOnce(expectedResult);

      const result = tableUtils.makeAdvancedValueFilter(
        column,
        operation,
        value,
        timezone
      );

      expect(filter.isNull).toHaveBeenCalled();
      expect(nullResult.not).toHaveBeenCalled();
      expect(notResult.and).toHaveBeenCalledWith(builtInResult);

      expect(filter[expectedFn]).toHaveBeenCalledWith(...args);
      expect(filter.invoke).not.toHaveBeenCalled();
      expect(result).toBe(expectedResult);
    }

    const testFilterWithOperation = (
      functionName,
      value,
      expectedFn,
      operation: FilterTypeValue,
      timezone: string,
      type: string,
      ...args
    ) => {
      const column = makeFilterColumn(type);
      const filter = column.filter();

      const expectedResult = makeFilterCondition();

      filter[expectedFn].mockReturnValueOnce(expectedResult);

      const result = tableUtils[functionName](
        column,
        operation,
        value,
        timezone
      );

      expect(filter[expectedFn]).toHaveBeenCalledWith(...args);
      expect(result).toBe(expectedResult);
    };

    const testAdvancedValueFilter = (
      value,
      expectedFn,
      operation: FilterTypeValue,
      timezone: string,
      type: string,
      ...args
    ) => {
      testFilterWithOperation(
        'makeAdvancedValueFilter',
        value,
        expectedFn,
        operation,
        timezone,
        type,
        ...args
      );
    };

    it('should return a date filter if column type is date', () => {
      const [startValue] = DateUtils.parseDateRange(
        dh,
        '2022-11-12',
        DEFAULT_TIME_ZONE_ID
      );
      testAdvancedValueFilter(
        '2022-11-12',
        FilterType.greaterThanOrEqualTo,
        'greaterThanOrEqualTo',
        DEFAULT_TIME_ZONE_ID,
        'io.deephaven.time.DateTime',
        startValue
      );
    });

    it('should return a number filter if column type is number', () => {
      testAdvancedValueFilter(
        '200',
        FilterType.eq,
        FilterType.eq,
        DEFAULT_TIME_ZONE_ID,
        'int',
        200
      );
    });

    it('should return a char filter if column type is char', () => {
      testAdvancedValueFilter(
        'c',
        FilterType.notEq,
        FilterType.notEq,
        DEFAULT_TIME_ZONE_ID,
        'char',
        'c'
      );
    });

    describe('column type is not date, number, or char', () => {
      it('should call eq function with the value if operation is "eq"', () => {
        testAdvancedValueFilter(
          'test',
          FilterType.eq,
          FilterType.eq,
          DEFAULT_TIME_ZONE_ID,
          'java.lang.String',
          'test'
        );
      });

      it('should call eqIgnoreCase function with the value if operation is "eqIgnoreCase"', () => {
        testAdvancedValueFilter(
          'test',
          FilterType.eqIgnoreCase,
          FilterType.eqIgnoreCase,
          DEFAULT_TIME_ZONE_ID,
          'java.lang.String',
          'test'
        );
      });

      it('should call notEq function with the value if operation is "notEq"', () => {
        testAdvancedValueFilter(
          'true',
          FilterType.notEq,
          FilterType.notEq,
          DEFAULT_TIME_ZONE_ID,
          'boolean',
          'true'
        );
      });

      it('should call notEqIgnoreCase function with the value if operation is "notEq"', () => {
        testAdvancedValueFilter(
          'true',
          FilterType.notEq,
          FilterType.notEq,
          DEFAULT_TIME_ZONE_ID,
          'boolean',
          'true'
        );
      });

      it('handles filter types with argument of value (eq, eqIgnoreCase, notEq, notEqIgnoreCase, greaterThan, greaterThanOrEqualTo, lessThan, lessThanOrEqualTo)', () => {
        // eslint-disable-next-line no-restricted-syntax
        for (const value of filterTypesWithArgument) {
          testAdvancedValueFilter(
            'test',
            value,
            value,
            DEFAULT_TIME_ZONE_ID,
            'java.lang.String',
            'test'
          );
        }
      });

      it('handles filter types with no arguments (isTrue, isFalse, isNull)', () => {
        // eslint-disable-next-line no-restricted-syntax
        for (const value of filterTypesWithNoArguments) {
          testAdvancedValueFilter(
            'test',
            value,
            value,
            DEFAULT_TIME_ZONE_ID,
            'java.lang.String'
          );
        }
      });

      it('handles contains', () => {
        testBuiltInFilter(
          'java.lang.String',
          FilterType.contains,
          'test',
          DEFAULT_TIME_ZONE_ID,
          'containsIgnoreCase',
          'test'
        );
      });

      it('handles notContains', () => {
        const column = makeFilterColumn('java.lang.String');
        const filter = column.filter();

        const nullResult = makeFilterCondition();
        const notResult = makeFilterColumn();
        const matchesResult = makeFilterCondition();
        const expectedResult = makeFilterCondition();

        asMock(filter.isNull).mockReturnValueOnce(nullResult);

        asMock(filter.matchesIgnoreCase).mockReturnValueOnce(matchesResult);

        matchesResult.not.mockReturnValueOnce(notResult);

        nullResult.or.mockReturnValueOnce(expectedResult);

        const result = tableUtils.makeAdvancedValueFilter(
          column,
          FilterType.notContains,
          'test',
          DEFAULT_TIME_ZONE_ID
        );

        expect(filter.isNull).toHaveBeenCalled();
        expect(nullResult.or).toHaveBeenCalledWith(notResult);

        // A negated contains doesn't match across newlines on legacy workers
        expect(filter.matchesIgnoreCase).toHaveBeenCalledWith(
          `(?s).*\\Qtest\\E.*`
        );
        expect(filter.invoke).not.toHaveBeenCalled();

        expect(result).toBe(expectedResult);
      });

      it('handles startsWith', () => {
        testBuiltInFilter(
          'java.lang.String',
          FilterType.startsWith,
          'test',
          DEFAULT_TIME_ZONE_ID,
          'matchesIgnoreCase',
          `(?s)\\Qtest\\E.*`
        );
      });

      it('handles endsWith', () => {
        testBuiltInFilter(
          'java.lang.String',
          FilterType.endsWith,
          'test',
          DEFAULT_TIME_ZONE_ID,
          'matchesIgnoreCase',
          `(?s).*\\Qtest\\E`
        );
      });

      it('should throw an error for unexpected filter operations', () => {
        const column = makeFilterColumn('java.lang.String');

        // eslint-disable-next-line no-restricted-syntax
        for (const operation of invalidFilterTypes) {
          expect(() =>
            tableUtils.makeAdvancedValueFilter(
              column,
              operation,
              'test',
              DEFAULT_TIME_ZONE_ID
            )
          ).toThrowError(`Unexpected filter operation: ${operation}`);
        }
      });
    });
  });

  describe('quick number filters', () => {
    function testNumberFilter(text, expectedFn, ...args) {
      testFilter('makeQuickNumberFilter', text, expectedFn, ...args);
    }

    it('handles default operation', () => {
      testNumberFilter('52', FilterType.eq, 52);
    });

    it('handles empty cases', () => {
      const column = makeFilterColumn();

      expect(tableUtils.makeQuickNumberFilter(column, '')).toBe(null);
    });

    it('handles invalid cases', () => {
      const column = makeFilterColumn();

      expect(tableUtils.makeQuickNumberFilter(column, 'j*($%U#@(')).toBe(null);
      expect(tableUtils.makeQuickNumberFilter(column, '<=')).toBe(null);
      expect(tableUtils.makeQuickNumberFilter(column, '<=> 50')).toBe(null);
      expect(tableUtils.makeQuickNumberFilter(column, '== 50')).toBe(null);
      expect(tableUtils.makeQuickNumberFilter(column, '> x')).toBe(null);
      expect(tableUtils.makeQuickNumberFilter(column, '50>')).toBe(null);
      expect(tableUtils.makeQuickNumberFilter(column, '4,00')).toBe(null);
      expect(tableUtils.makeQuickNumberFilter(column, '4,00000')).toBe(null);
      expect(tableUtils.makeQuickNumberFilter(column, '40.40.40')).toBe(null);
    });

    it('handles default operation', () => {
      testNumberFilter('52', FilterType.eq, 52);
      testNumberFilter(42, FilterType.eq, 42);
      testNumberFilter('-64', FilterType.eq, -64);
      testNumberFilter('- 8', FilterType.eq, -8);
      testNumberFilter('    88\n  ', FilterType.eq, 88);
    });

    it('handles = operation', () => {
      testNumberFilter('=20', FilterType.eq, 20);
      testNumberFilter('= 99', FilterType.eq, 99);
      testNumberFilter(' = - 14  ', FilterType.eq, -14);
    });

    it('handles > operation', () => {
      testNumberFilter('>42', FilterType.greaterThan, 42);
      testNumberFilter('> 44', FilterType.greaterThan, 44);
      testNumberFilter('  >-24', FilterType.greaterThan, -24);
      testNumberFilter('  > - 9  ', FilterType.greaterThan, -9);
    });

    it('handles >= operation', () => {
      testNumberFilter('>=42', FilterType.greaterThanOrEqualTo, 42);
      testNumberFilter('>= 44', FilterType.greaterThanOrEqualTo, 44);
      testNumberFilter('  >=-24', FilterType.greaterThanOrEqualTo, -24);
      testNumberFilter('  >= - 9  ', FilterType.greaterThanOrEqualTo, -9);
    });

    it('handles => operation', () => {
      testNumberFilter('=>42', FilterType.greaterThanOrEqualTo, 42);
      testNumberFilter('=> 44', FilterType.greaterThanOrEqualTo, 44);
      testNumberFilter('  =>-24', FilterType.greaterThanOrEqualTo, -24);
      testNumberFilter('  => - 9  ', FilterType.greaterThanOrEqualTo, -9);
    });

    it('handles <= operation', () => {
      testNumberFilter('<=42', FilterType.lessThanOrEqualTo, 42);
      testNumberFilter('<= 44', FilterType.lessThanOrEqualTo, 44);
      testNumberFilter('  <=-24', FilterType.lessThanOrEqualTo, -24);
      testNumberFilter('  <= - 9  ', FilterType.lessThanOrEqualTo, -9);
    });

    it('handles =< operation', () => {
      testNumberFilter('=<42', FilterType.lessThanOrEqualTo, 42);
      testNumberFilter('=< 44', FilterType.lessThanOrEqualTo, 44);
      testNumberFilter('  =<-24', FilterType.lessThanOrEqualTo, -24);
      testNumberFilter('  =< - 9  ', FilterType.lessThanOrEqualTo, -9);
    });

    it('handles decimals', () => {
      testNumberFilter('<=4.2', FilterType.lessThanOrEqualTo, 4.2);
      testNumberFilter('>= 4.4', FilterType.greaterThanOrEqualTo, 4.4);
      testNumberFilter('  =-2.4', FilterType.eq, -2.4);
      testNumberFilter('  > - 9.01  ', FilterType.greaterThan, -9.01);
    });

    it('handles commas', () => {
      testNumberFilter('<=4,000.2', FilterType.lessThanOrEqualTo, 4000.2);
      testNumberFilter(
        '>= 4,000,000.4',
        FilterType.greaterThanOrEqualTo,
        4000000.4
      );
      testNumberFilter('  =-2,420.4', FilterType.eq, -2420.4);
      testNumberFilter(
        '  > - 9,999,999.01  ',
        FilterType.greaterThan,
        -9999999.01
      );
    });

    it('handles null', () => {
      testNumberFilter('null', FilterType.isNull);
      testNumberFilter('  null  \n ', FilterType.isNull);
    });
    it('handles NaN cases', () => {
      const column = makeFilterColumn();
      const columnFilter = column.filter();
      tableUtils.makeQuickNumberFilter(column, 'NAN');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isNaN', columnFilter);
      tableUtils.makeQuickNumberFilter(column, 'NaN');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isNaN', columnFilter);
      tableUtils.makeQuickNumberFilter(column, 'nan');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isNaN', columnFilter);
    });
    it('handles infinity cases', () => {
      const column = makeFilterColumn();
      const columnFilter = column.filter();

      tableUtils.makeQuickNumberFilter(column, 'inf  ');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isInf', columnFilter);
      expect(columnFilter.greaterThan).toHaveBeenCalled();

      tableUtils.makeQuickNumberFilter(column, '  infinity');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isInf', columnFilter);
      expect(columnFilter.greaterThan).toHaveBeenCalled();

      tableUtils.makeQuickNumberFilter(column, ' - infinity');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isInf', columnFilter);
      expect(columnFilter.lessThan).toHaveBeenCalled();

      tableUtils.makeQuickNumberFilter(column, 'INFINITY');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isInf', columnFilter);
      expect(columnFilter.greaterThan).toHaveBeenCalled();

      tableUtils.makeQuickNumberFilter(column, '\u221E');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isInf', columnFilter);
      expect(columnFilter.greaterThan).toHaveBeenCalled();

      tableUtils.makeQuickNumberFilter(column, '- \u221E');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isInf', columnFilter);
      expect(columnFilter.lessThan).toHaveBeenCalled();
    });
    it('handles abnormal filter not equal cases', () => {
      const column = makeFilterColumn();
      const columnFilter = column.filter();

      let expectFilterCondition: MockFilterCondition | null = null;
      let expectAndFilterCondition: MockFilterCondition | null = null;

      expectFilterCondition = mockFilterConditionReturnValue(
        dh.FilterCondition.invoke
      );
      tableUtils.makeQuickNumberFilter(column, '!NAN');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isNaN', columnFilter);
      expect(expectFilterCondition.not).toHaveBeenCalledTimes(1);

      expectFilterCondition = mockFilterConditionReturnValue(
        dh.FilterCondition.invoke
      );
      tableUtils.makeQuickNumberFilter(column, '!=nan');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isNaN', columnFilter);
      expect(expectFilterCondition.not).toHaveBeenCalledTimes(1);

      expectFilterCondition = mockFilterConditionReturnValue(
        dh.FilterCondition.invoke
      );
      tableUtils.makeQuickNumberFilter(column, '!= NaN');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isNaN', columnFilter);
      expect(expectFilterCondition.not).toHaveBeenCalledTimes(1);

      expectFilterCondition = mockFilterConditionReturnValue(
        dh.FilterCondition.invoke
      );
      expectAndFilterCondition = mockFilterConditionReturnValue(
        expectFilterCondition.and
      );
      tableUtils.makeQuickNumberFilter(column, '!INFINITY');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isInf', columnFilter);
      expect(columnFilter.greaterThan).toHaveBeenCalled();
      expect(expectFilterCondition.and).toHaveBeenCalledTimes(1);
      expect(expectAndFilterCondition.not).toHaveBeenCalledTimes(1);

      expectFilterCondition = mockFilterConditionReturnValue(
        dh.FilterCondition.invoke
      );
      expectAndFilterCondition = mockFilterConditionReturnValue(
        expectFilterCondition.and
      );
      tableUtils.makeQuickNumberFilter(column, '!= inf');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isInf', columnFilter);
      expect(columnFilter.greaterThan).toHaveBeenCalled();
      expect(expectFilterCondition.and).toHaveBeenCalledTimes(1);
      expect(expectAndFilterCondition.not).toHaveBeenCalledTimes(1);

      expectFilterCondition = mockFilterConditionReturnValue(
        dh.FilterCondition.invoke
      );
      expectAndFilterCondition = mockFilterConditionReturnValue(
        expectFilterCondition.and
      );
      tableUtils.makeQuickNumberFilter(column, '!= - \u221E');
      expect(dh.FilterCondition.invoke).toBeCalledWith('isInf', columnFilter);
      expect(columnFilter.lessThan).toHaveBeenCalled();
      expect(expectFilterCondition.and).toHaveBeenCalledTimes(1);
      expect(expectAndFilterCondition.not).toHaveBeenCalledTimes(1);

      expectFilterCondition = mockFilterConditionReturnValue(
        columnFilter.isNull
      );
      tableUtils.makeQuickNumberFilter(column, '!null');
      expect(expectFilterCondition.not).toHaveBeenCalledTimes(1);

      expectFilterCondition = mockFilterConditionReturnValue(
        columnFilter.isNull
      );
      tableUtils.makeQuickNumberFilter(column, '!= null');
      expect(expectFilterCondition.not).toHaveBeenCalledTimes(1);
    });

    it('should return null if it is an abnormal value with unsupported operations', () => {
      const column = makeFilterColumn();
      expect(tableUtils.makeQuickNumberFilter(column, '>=NaN')).toBeNull();
    });
  });

  describe('quick boolean filters', () => {
    function testBooleanFilter(text, expectedFn, ...args) {
      testFilter('makeQuickBooleanFilter', text, expectedFn, ...args);
    }

    function testMultiBooleanFilter(text, expectedFilters) {
      testMultiFilter(
        'boolean',
        'makeQuickBooleanFilter',
        text,
        'America/New_York',
        expectedFilters
      );
    }

    it('handles empty cases', () => {
      const column = makeFilterColumn();

      expect(tableUtils.makeQuickBooleanFilter(column, '')).toBe(null);
    });

    it('handles invalid cases', () => {
      const column = makeFilterColumn();

      expect(tableUtils.makeQuickBooleanFilter(column, 'U()$#@')).toBe(null);
      expect(tableUtils.makeQuickBooleanFilter(column, 'invalid str')).toBe(
        null
      );
      expect(tableUtils.makeQuickBooleanFilter(column, 'nu ll')).toBe(null);
      expect(tableUtils.makeQuickBooleanFilter(column, 'truel')).toBe(null);
      expect(tableUtils.makeQuickBooleanFilter(column, 'falsel')).toBe(null);
      expect(tableUtils.makeQuickBooleanFilter(column, 'truefalse')).toBe(null);
      expect(tableUtils.makeQuickBooleanFilter(column, 'falsetrue')).toBe(null);
      expect(tableUtils.makeQuickBooleanFilter(column, 4)).toBe(null);
    });

    it('handles true/false properly', () => {
      testBooleanFilter(false, FilterType.isFalse);
      testBooleanFilter(true, FilterType.isTrue);
    });

    it('handles 1 and 0 properly', () => {
      testBooleanFilter('0', FilterType.isFalse);
      testBooleanFilter('   0    ', FilterType.isFalse);
      testBooleanFilter(0, FilterType.isFalse);

      testBooleanFilter('1', FilterType.isTrue);
      testBooleanFilter('   1 \n   ', FilterType.isTrue);
      testBooleanFilter(1, FilterType.isTrue);
    });

    it('handles null properly', () => {
      testBooleanFilter('null', FilterType.isNull);
      testBooleanFilter('    null \n  ', FilterType.isNull);
      testBooleanFilter('Null', FilterType.isNull);
      testBooleanFilter('NULL', FilterType.isNull);
      testBooleanFilter('NuLl', FilterType.isNull);
      testBooleanFilter('   nULl   \n', FilterType.isNull);
    });

    it('handles not null properly', () => {
      testMultiBooleanFilter('!= null', [
        [FilterType.isNull, FilterOperator.not],
      ]);
      testMultiBooleanFilter('! null', [
        [FilterType.isNull, FilterOperator.not],
      ]);
      testMultiBooleanFilter('! nUll', [
        [FilterType.isNull, FilterOperator.not],
      ]);
      testMultiBooleanFilter('!= NULL', [
        [FilterType.isNull, FilterOperator.not],
      ]);
    });

    it('handles true properly', () => {
      testBooleanFilter('t', FilterType.isTrue);
      testBooleanFilter('tr', FilterType.isTrue);
      testBooleanFilter('tru', FilterType.isTrue);
      testBooleanFilter('true', FilterType.isTrue);
      testBooleanFilter('T', FilterType.isTrue);
      testBooleanFilter('TRUE', FilterType.isTrue);
      testBooleanFilter('  true   \n  ', FilterType.isTrue);
      testBooleanFilter('   TRuE   \n ', FilterType.isTrue);

      testMultiBooleanFilter('!= t', [[FilterType.isTrue, FilterOperator.not]]);
      testMultiBooleanFilter('! TRUE', [
        [FilterType.isTrue, FilterOperator.not],
      ]);
    });

    it('handles false properly', () => {
      testBooleanFilter('f', FilterType.isFalse);
      testBooleanFilter('fa', FilterType.isFalse);
      testBooleanFilter('fal', FilterType.isFalse);
      testBooleanFilter('false', FilterType.isFalse);
      testBooleanFilter('FALSE', FilterType.isFalse);
      testBooleanFilter('F', FilterType.isFalse);
      testBooleanFilter(' F  \n ', FilterType.isFalse);
      testBooleanFilter(' FaLSe  \n ', FilterType.isFalse);

      testMultiBooleanFilter('!= fa', [
        [FilterType.isFalse, FilterOperator.not],
      ]);
      testMultiBooleanFilter('! FALse', [
        [FilterType.isFalse, FilterOperator.not],
      ]);
    });
  });

  describe('quick date filters', () => {
    function testDateFilter(text, expectedFilters) {
      testMultiFilter(
        'io.deephaven.time.DateTime',
        'makeQuickDateFilter',
        text,
        'America/New_York',
        expectedFilters
      );
    }

    it('handles invalid cases', () => {
      const column = makeFilterColumn();

      expect(() => tableUtils.makeQuickDateFilter(column, '', '')).toThrow();

      expect(() => tableUtils.makeQuickDateFilter(column, '>', '')).toThrow();
      expect(() =>
        tableUtils.makeQuickDateFilter(column, 'U()$#@', '')
      ).toThrow();
      expect(() =>
        tableUtils.makeQuickDateFilter(column, 'invalid str', '')
      ).toThrow();
      expect(() =>
        tableUtils.makeQuickDateFilter(column, 'nu ll', '')
      ).toThrow();
      expect(() =>
        tableUtils.makeQuickDateFilter(column, '20193-02-02', '')
      ).toThrow();
      expect(() =>
        tableUtils.makeQuickDateFilter(column, '302-111-303', '')
      ).toThrow();
      expect(() =>
        tableUtils.makeQuickDateFilter(column, 4 as unknown as string, '')
      ).toThrow();

      // Missing time zone
      expect(() =>
        tableUtils.makeQuickDateFilter(column, '2021-10-19', '')
      ).toThrow();
    });

    it('handles year', () => {
      testDateFilter('2018', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 0).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2019, 0).getTime()],
      ]);
      testDateFilter('>=2018', [
        [FilterType.greaterThanOrEqualTo, null, new Date(2018, 0).getTime()],
      ]);
      testDateFilter('>2018', [
        [FilterType.greaterThanOrEqualTo, null, new Date(2019, 0).getTime()],
      ]);
      testDateFilter('<=2018', [
        [FilterType.lessThan, null, new Date(2019, 0).getTime()],
      ]);
      testDateFilter('<2018', [
        [FilterType.lessThan, null, new Date(2018, 0).getTime()],
      ]);
    });

    it('handles year-month', () => {
      testDateFilter('2018-09', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2018, 9).getTime()],
      ]);
      testDateFilter('2018-9', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2018, 9).getTime()],
      ]);
      testDateFilter('>=2018-09', [
        [FilterType.greaterThanOrEqualTo, null, new Date(2018, 8).getTime()],
      ]);
      testDateFilter('>2018-09', [
        [FilterType.greaterThanOrEqualTo, null, new Date(2018, 9).getTime()],
      ]);
      testDateFilter('<=2018-09', [
        [FilterType.lessThan, null, new Date(2018, 9).getTime()],
      ]);
      testDateFilter('<2018-09', [
        [FilterType.lessThan, null, new Date(2018, 8).getTime()],
      ]);
    });

    it('handles year-month-day', () => {
      testDateFilter('2018-09-27', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8, 27).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2018, 8, 28).getTime()],
      ]);
      testDateFilter('2018-9-27', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8, 27).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2018, 8, 28).getTime()],
      ]);
      testDateFilter('2018-9-7', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8, 7).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2018, 8, 8).getTime()],
      ]);
      testDateFilter('>=2018-09-27', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 27).getTime(),
        ],
      ]);
      testDateFilter('>2018-09-27', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 28).getTime(),
        ],
      ]);
      testDateFilter('<=2018-09-27', [
        [FilterType.lessThan, null, new Date(2018, 8, 28).getTime()],
      ]);
      testDateFilter('<2018-09-27', [
        [FilterType.lessThan, null, new Date(2018, 8, 27).getTime()],
      ]);
    });

    it('handles year-month-day hh:mm', () => {
      testDateFilter('2018-09-27 04:20', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8, 27, 4, 20).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2018, 8, 27, 4, 21).getTime()],
      ]);
      testDateFilter('>=2018-09-27 04:20', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 27, 4, 20).getTime(),
        ],
      ]);
      testDateFilter('>2018-09-27 04:20', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 27, 4, 21).getTime(),
        ],
      ]);
      testDateFilter('<=2018-09-27 04:20', [
        [FilterType.lessThan, null, new Date(2018, 8, 27, 4, 21).getTime()],
      ]);
      testDateFilter('<2018-09-27 04:20', [
        [FilterType.lessThan, null, new Date(2018, 8, 27, 4, 20).getTime()],
      ]);
    });

    it('handles year-month-day hh:mm:ss', () => {
      testDateFilter('2018-09-27 04:20:35', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8, 27, 4, 20, 35).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2018, 8, 27, 4, 20, 36).getTime()],
      ]);
      testDateFilter('>=2018-09-27 04:20:35', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 27, 4, 20, 35).getTime(),
        ],
      ]);
      testDateFilter('>2018-09-27 04:20:35', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 27, 4, 20, 36).getTime(),
        ],
      ]);
      testDateFilter('<=2018-09-27 04:20:35', [
        [FilterType.lessThan, null, new Date(2018, 8, 27, 4, 20, 36).getTime()],
      ]);
      testDateFilter('<2018-09-27 04:20:35', [
        [FilterType.lessThan, null, new Date(2018, 8, 27, 4, 20, 35).getTime()],
      ]);
    });

    it('handles year-month-day hh:mm:ss.SSS', () => {
      testDateFilter('2018-09-27 04:20:35.123', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
        [
          FilterType.lessThan,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 124).getTime(),
        ],
      ]);
      testDateFilter('>=2018-09-27 04:20:35.123', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
      testDateFilter('>2018-09-27 04:20:35.123', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 124).getTime(),
        ],
      ]);
      testDateFilter('<=2018-09-27 04:20:35.123', [
        [
          FilterType.lessThan,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 124).getTime(),
        ],
      ]);
      testDateFilter('<2018-09-27 04:20:35.123', [
        [
          FilterType.lessThan,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
    });

    it('handles micros year-month-day hh:mm:ss.SSSSSS', () => {
      // Since our mock can only handle to millis, check that the parse function is called with the right values
      const mock = jest.fn(
        (_format, dateString) =>
          Date.parse(dateString) as unknown as DateWrapper
      );

      dh.i18n.DateTimeFormat.parse = mock;
      testDateFilter('2018-09-27 04:20:35.123456', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
        [
          FilterType.lessThan,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        1,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123456000',
        EXPECT_TIME_ZONE_PARAM
      );
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        2,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123457000',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();

      testDateFilter('>=2018-09-27 04:20:35.123456', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        1,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123456000',
        EXPECT_TIME_ZONE_PARAM
      );
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        2,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123457000',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();

      testDateFilter('>2018-09-27 04:20:35.123456', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        1,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123456000',
        EXPECT_TIME_ZONE_PARAM
      );
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        2,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123457000',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();

      testDateFilter('<=2018-09-27 04:20:35.123456', [
        [
          FilterType.lessThan,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        1,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123456000',
        EXPECT_TIME_ZONE_PARAM
      );
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        2,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123457000',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();

      testDateFilter('<2018-09-27 04:20:35.123456', [
        [
          FilterType.lessThan,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        1,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123456000',
        EXPECT_TIME_ZONE_PARAM
      );
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        2,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123457000',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();
    });

    it('handles nanos year-month-day hh:mm:ss.SSSSSSSSS', () => {
      const mock = jest.fn(
        (_format, dateString) =>
          Date.parse(dateString) as unknown as DateWrapper
      );
      // Since our mock can only handle to millis, check that the parse function is called with the right values
      dh.i18n.DateTimeFormat.parse = mock;
      testDateFilter('2018-09-27 04:20:35.123456789', [
        [FilterType.eq, null, new Date(2018, 8, 27, 4, 20, 35, 123).getTime()],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).toHaveBeenCalledWith(
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123456789',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();

      testDateFilter('>=2018-09-27 04:20:35.123456789', [
        [
          FilterType.greaterThanOrEqualTo,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).toHaveBeenCalledWith(
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123456789',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();

      testDateFilter('>2018-09-27 04:20:35.123456789', [
        [
          FilterType.greaterThan,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).toHaveBeenCalledWith(
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123456789',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();

      testDateFilter('<=2018-09-27 04:20:35.123456789', [
        [
          FilterType.lessThanOrEqualTo,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).toHaveBeenCalledWith(
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123456789',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();

      testDateFilter('<2018-09-27 04:20:35.123456789', [
        [
          FilterType.lessThan,
          null,
          new Date(2018, 8, 27, 4, 20, 35, 123).getTime(),
        ],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).toHaveBeenCalledWith(
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.123456789',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();
    });

    it('handles different delimiters', () => {
      testDateFilter('<2018/09/27', [
        [FilterType.lessThan, null, new Date(2018, 8, 27).getTime()],
      ]);
      testDateFilter('<2018.09.27', [
        [FilterType.lessThan, null, new Date(2018, 8, 27).getTime()],
      ]);
    });

    it('handles overflows', () => {
      const mock = jest.fn(
        (_format, dateString) =>
          Date.parse(dateString) as unknown as DateWrapper
      );
      // Since our mock can only handle to millis, check that the parse function is called with the right values
      dh.i18n.DateTimeFormat.parse = mock;
      testDateFilter('2018-09-27 04:20:35.99999999', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8, 27, 4, 20, 35, 999).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2018, 8, 27, 4, 20, 36).getTime()],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        1,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:35.999999990',
        EXPECT_TIME_ZONE_PARAM
      );
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        2,
        DateUtils.FULL_DATE_FORMAT,
        '2018-09-27 04:20:36.000000000',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();

      testDateFilter('2018-12-31 23:59:59.99999999', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 11, 31, 23, 59, 59, 999).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2019, 0, 1).getTime()],
      ]);
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        1,
        DateUtils.FULL_DATE_FORMAT,
        '2018-12-31 23:59:59.999999990',
        EXPECT_TIME_ZONE_PARAM
      );
      expect(dh.i18n.DateTimeFormat.parse).nthCalledWith(
        2,
        DateUtils.FULL_DATE_FORMAT,
        '2019-01-01 00:00:00.000000000',
        EXPECT_TIME_ZONE_PARAM
      );
      mock.mockClear();
    });

    it('handles different delimiters', () => {
      testDateFilter('<2018/09/27', [
        [FilterType.lessThan, null, new Date(2018, 8, 27).getTime()],
      ]);
      testDateFilter('<2018.09.27', [
        [FilterType.lessThan, null, new Date(2018, 8, 27).getTime()],
      ]);
    });

    it('handles date keywords', () => {
      const now = new Date(2018, 8, 25, 4, 20, 9, 52).getTime();
      const originalNow = Date.now;
      Date.now = jest.fn(() => now);

      testDateFilter('today', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8, 25).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2018, 8, 26).getTime()],
      ]);

      testDateFilter('yesterday', [
        [
          FilterType.greaterThanOrEqualTo,
          FilterOperator.and,
          new Date(2018, 8, 24).getTime(),
        ],
        [FilterType.lessThan, null, new Date(2018, 8, 25).getTime()],
      ]);

      testDateFilter('now', [[FilterType.eq, null, now]]);

      Date.now = originalNow;
    });
    it('handles null and not null date', () => {
      testDateFilter('null', [[FilterType.isNull]]);
      testDateFilter('=null', [[FilterType.isNull]]);
      testDateFilter('= null', [[FilterType.isNull]]);
      testDateFilter('!= null', [[FilterType.isNull, FilterOperator.not]]);
      testDateFilter('! null', [[FilterType.isNull, FilterOperator.not]]);
    });
  });

  describe('quick text filters', () => {
    function testTextFilter(text, expectedFn, ...args) {
      testFilter('makeQuickTextFilter', text, expectedFn, ...args);
    }

    function testBuiltInFilter(text, expectedFn, ...args) {
      const column = makeFilterColumn();
      const filter = column.filter();

      const nullResult = makeFilterCondition();
      const notResult = makeFilterCondition();
      const builtInResult = makeFilterCondition();
      const expectedResult = makeFilterCondition();

      asMock(filter.isNull).mockReturnValueOnce(nullResult);

      nullResult.not.mockReturnValueOnce(notResult);

      asMock(filter[expectedFn]).mockReturnValueOnce(builtInResult);

      notResult.and.mockReturnValueOnce(expectedResult);

      const result = tableUtils.makeQuickTextFilter(column, text);

      expect(filter.isNull).toHaveBeenCalled();
      expect(nullResult.not).toHaveBeenCalled();
      expect(notResult.and).toHaveBeenCalledWith(builtInResult);

      expect(filter[expectedFn]).toHaveBeenCalledWith(...args);
      expect(filter.invoke).not.toHaveBeenCalled();
      expect(result).toBe(expectedResult);
    }

    it('handles empty cases', () => {
      const column = makeFilterColumn();

      expect(tableUtils.makeQuickTextFilter(column, '')).toBe(null);
    });

    it('handles null cases', () => {
      testTextFilter('null', FilterType.isNull);
      testTextFilter('    null   \n   ', FilterType.isNull);
      testTextFilter('  NuLl   \n', FilterType.isNull);
      testTextFilter('=null', FilterType.isNull);
    });

    it('handles in/starts with/ends with null cases', () => {
      testBuiltInFilter('~null', 'containsIgnoreCase', 'null');
      testBuiltInFilter('null*', 'matchesIgnoreCase', '(?s)\\Qnull\\E.*');
      testBuiltInFilter('=null*', 'matchesIgnoreCase', '(?s)\\Qnull\\E.*');
      testBuiltInFilter('*null', 'matchesIgnoreCase', '(?s).*\\Qnull\\E');
      testBuiltInFilter('=*null', 'matchesIgnoreCase', '(?s).*\\Qnull\\E');
    });

    it('handles not null cases', () => {
      const column = makeFilterColumn();
      const filter = column.filter();

      const expectedNullFilter = makeFilterCondition();
      asMock(filter.isNull).mockReturnValueOnce(expectedNullFilter);

      const expectedNotFilter = makeFilterCondition();
      expectedNullFilter.not.mockReturnValueOnce(expectedNotFilter);

      const result = tableUtils.makeQuickTextFilter(column, '!null');
      expect(filter.isNull).toHaveBeenCalled();
      expect(expectedNullFilter.not).toHaveBeenCalled();
      expect(result).toBe(expectedNotFilter);
    });

    it('handles escaped null', () => {
      testTextFilter('\\null', FilterType.eqIgnoreCase, 'null');
      testTextFilter('    \\null   \n   ', FilterType.eqIgnoreCase, 'null');
      testTextFilter('  \\NuLl   \n', FilterType.eqIgnoreCase, 'null');
      testTextFilter('=\\null', FilterType.eqIgnoreCase, 'null');
    });

    it('handles equals cases', () => {
      testTextFilter('foo', FilterType.eqIgnoreCase, 'foo');
      testTextFilter('=foo', FilterType.eqIgnoreCase, 'foo');
    });

    it('handles in cases', () => {
      testBuiltInFilter('~foo', 'containsIgnoreCase', 'foo');
    });

    it('handles starts with cases', () => {
      testBuiltInFilter('=foo*', 'matchesIgnoreCase', '(?s)\\Qfoo\\E.*');
      testBuiltInFilter('foo*', 'matchesIgnoreCase', '(?s)\\Qfoo\\E.*');
    });

    it('handles escaping starts with cases', () => {
      testTextFilter('foo\\*', FilterType.eqIgnoreCase, 'foo*');
      testTextFilter('=foo\\*', FilterType.eqIgnoreCase, 'foo*');
    });

    it('handles ends with cases', () => {
      testBuiltInFilter('=*foo', 'matchesIgnoreCase', '(?s).*\\Qfoo\\E');
      testBuiltInFilter('*foo', 'matchesIgnoreCase', '(?s).*\\Qfoo\\E');
    });

    it('handles escaping ends with cases', () => {
      testTextFilter('\\*foo', FilterType.eqIgnoreCase, '*foo');
      testTextFilter('=\\*foo', FilterType.eqIgnoreCase, '*foo');
    });
  });

  describe('multiple conditionals', () => {
    it('handles && multi filter case', () => {
      testMultiFilter(
        'int',
        'makeQuickFilter',
        '>10 && <20',
        'America/New_York',
        [
          [FilterType.greaterThan, FilterOperator.and, 10],
          [FilterType.lessThan, null, 20],
        ]
      );
    });

    it('handles || multi filter case', () => {
      testMultiFilter(
        'int',
        'makeQuickFilter',
        '>30 || <20',
        'America/New_York',
        [
          [FilterType.greaterThan, FilterOperator.or, 30],
          [FilterType.lessThan, null, 20],
        ]
      );
    });

    it('handles && and || case', () => {
      testMultiFilter(
        'int',
        'makeQuickFilter',
        '>10 && < 20 || =50',
        'America/New_York',
        [
          [FilterType.greaterThan, FilterOperator.and, 10],
          [FilterType.lessThan, FilterOperator.or, 20],
          [FilterType.eq, null, 50],
        ]
      );
    });

    it('throws an error if filter for andComponent is null', () => {
      const column = makeFilterColumn('char');
      expect(() =>
        tableUtils.makeQuickFilter(column, '12a && 13 || 12')
      ).toThrowError('Unable to parse quick filter from text 12a && 13 || 12');
    });
  });

  describe('quick char filters', () => {
    function testCharFilter(text, expectedFn, ...args) {
      testFilter('makeQuickCharFilter', text, expectedFn, ...args);
    }

    it('handles default operation', () => {
      testCharFilter('c', FilterType.eq, 'c');
    });

    it('handles empty cases', () => {
      const column = makeFilterColumn();

      expect(tableUtils.makeQuickCharFilter(column, '')).toBe(null);
    });

    it('handles invalid cases', () => {
      const column = makeFilterColumn();

      expect(tableUtils.makeQuickCharFilter(column, 'j*($%U#@(')).toBe(null);
      expect(tableUtils.makeQuickCharFilter(column, '<=')).toBe(null);
      expect(tableUtils.makeQuickCharFilter(column, '<=> c')).toBe(null);
      expect(tableUtils.makeQuickCharFilter(column, '== c')).toBe(null);
      expect(tableUtils.makeQuickCharFilter(column, 'c>')).toBe(null);
    });

    it('handles default operation', () => {
      testCharFilter('d', FilterType.eq, 'd');
      testCharFilter('F', FilterType.eq, 'F');
    });

    it('handles shorthand operations', () => {
      testCharFilter('=c', FilterType.eq, 'c');
      testCharFilter('!=c', FilterType.notEq, 'c');
      testCharFilter('!c', FilterType.notEq, 'c');
    });

    it('handles range operations', () => {
      testCharFilter('>c', FilterType.greaterThan, '"c"');
      testCharFilter('>=c', FilterType.greaterThanOrEqualTo, '"c"');
      testCharFilter('=>c', FilterType.greaterThanOrEqualTo, '"c"');
      testCharFilter('<c', FilterType.lessThan, '"c"');
      testCharFilter('<=c', FilterType.lessThanOrEqualTo, '"c"');
      testCharFilter('=<c', FilterType.lessThanOrEqualTo, '"c"');
    });

    it('handles values that are already quoted', () => {
      testCharFilter('"c"', FilterType.eq, '"c"');
      testCharFilter("'c'", FilterType.eq, "'c'");
    });

    it('handles null', () => {
      testCharFilter('null', FilterType.isNull);
    });
  });

  describe('makeSelectValueFilter', () => {
    const testNoSelectedItems = (type: string, expectedValue: unknown) => {
      const column = makeFilterColumn(type);
      const filter = column.filter();

      const eqResult = makeFilterCondition();
      const notEqResult = makeFilterCondition();
      const expectedResult = makeFilterCondition();

      asMock(filter.eq).mockReturnValueOnce(eqResult);
      asMock(filter.notEq).mockReturnValueOnce(notEqResult);
      eqResult.and.mockReturnValueOnce(expectedResult);

      expect(tableUtils.makeSelectValueFilter(column, [], false)).toBe(
        expectedResult
      );
      expect(filter.eq).toHaveBeenCalledWith(expectedValue);
      expect(filter.notEq).toHaveBeenCalledWith(expectedValue);
      expect(eqResult.and).toHaveBeenCalledWith(notEqResult);
    };

    it('should return null if there are no selected values and invertSelection is true', () => {
      const column = makeFilterColumn();

      expect(tableUtils.makeSelectValueFilter(column, [], true)).toBeNull();
    });

    it('handles different column types when there are no selected values and invertSelection is false', () => {
      testNoSelectedItems('java.lang.String', 'a');
      testNoSelectedItems('boolean', true);
      testNoSelectedItems(
        'io.deephaven.db.tables.utils.DBDateTime',
        expect.any(Number)
      );
      testNoSelectedItems('int', 0);
    });

    it('handles non-empty selected values with null values and invertSelection is true', () => {
      const column = makeFilterColumn('java.lang.String');
      const filter = column.filter();

      const isNullResult = makeFilterCondition();
      const notResult = makeFilterCondition();
      const notInResult = makeFilterCondition();
      const expectedResult = makeFilterCondition();

      asMock(filter.notIn).mockReturnValueOnce(notInResult);
      asMock(filter.isNull).mockReturnValueOnce(isNullResult);
      isNullResult.not.mockReturnValueOnce(notResult);
      notResult.and.mockReturnValueOnce(expectedResult);
      expect(
        tableUtils.makeSelectValueFilter(column, [null, 'string'], true)
      ).toBe(expectedResult);
      expect(filter.notIn).toHaveBeenCalledWith(['string']);
      expect(notResult.and).toHaveBeenCalledWith(notInResult);
    });

    it('handles non-empty selected values with null values and invertSelection is false', () => {
      const column = makeFilterColumn('boolean');
      const filter = column.filter();

      const isNullResult = makeFilterCondition();
      const inResult = makeFilterCondition();
      const expectedResult = makeFilterCondition();

      asMock(filter.isNull).mockReturnValueOnce(isNullResult);
      asMock(filter.in).mockReturnValueOnce(inResult);
      isNullResult.or.mockReturnValueOnce(expectedResult);
      expect(
        tableUtils.makeSelectValueFilter(column, [null, true, false], false)
      ).toBe(expectedResult);
      expect(filter.in).toHaveBeenCalledWith([true, false]);
      expect(isNullResult.or).toHaveBeenCalledWith(inResult);
    });

    it('handles all null values as selected values and invertSelection true', () => {
      const column = makeFilterColumn('boolean');
      const filter = column.filter();

      const isNullResult = makeFilterCondition();
      const expectedResult = makeFilterCondition();

      asMock(filter.isNull).mockReturnValueOnce(isNullResult);
      isNullResult.not.mockReturnValueOnce(expectedResult);
      expect(
        tableUtils.makeSelectValueFilter(column, [null, null, null], true)
      ).toBe(expectedResult);
    });

    it('handles all null values as selected values and invertSelection false', () => {
      const column = makeFilterColumn('boolean');
      const filter = column.filter();

      const isNullResult = makeFilterCondition();

      asMock(filter.isNull).mockReturnValueOnce(isNullResult);
      expect(
        tableUtils.makeSelectValueFilter(column, [null, null, null], false)
      ).toBe(isNullResult);
    });

    it('handles non-empty selected values but no null values and invertSelection is true', () => {
      const column = makeFilterColumn('int');
      const filter = column.filter();

      const expectedResult = makeFilterCondition();

      asMock(filter.notIn).mockReturnValueOnce(expectedResult);
      expect(tableUtils.makeSelectValueFilter(column, [1, 2, 3], true)).toBe(
        expectedResult
      );
      expect(filter.notIn).toHaveBeenCalledWith([1, 2, 3]);
    });

    it('handles non-empty selected values but no null values and invertSelection is false', () => {
      const column = makeFilterColumn('int');
      const filter = column.filter();

      const expectedResult = makeFilterCondition();

      asMock(filter.in).mockReturnValueOnce(expectedResult);
      expect(tableUtils.makeSelectValueFilter(column, [1, 2, 3], false)).toBe(
        expectedResult
      );
      expect(filter.in).toHaveBeenCalledWith([1, 2, 3]);
    });
  });
});

describe('makeCancelableTableEventPromise', () => {
  const DEFAULT_EVENT = 'DEFAULT_EVENT';
  const DEFAULT_TABLE = {
    removeEventListener: jest.fn(),
    addEventListener: jest.fn(() => DEFAULT_TABLE.removeEventListener),
  };
  function makeCancelableTableEventPromise(
    table = DEFAULT_TABLE,
    event = DEFAULT_EVENT,
    timeout = 0,
    matcher = null
  ) {
    const promise = TableUtils.makeCancelableTableEventPromise(
      table,
      event,
      timeout,
      matcher
    );
    promise.catch(() => null);
    return promise;
  }
  beforeAll(() => {
    jest.useFakeTimers();
  });
  afterAll(() => {
    jest.useRealTimers();
  });
  afterEach(() => {
    jest.clearAllTimers();
    DEFAULT_TABLE.removeEventListener.mockClear();
  });

  it('Subscribes to a given event, returns a cancelable promise', () => {
    const cancelablePromise = makeCancelableTableEventPromise();
    expect(DEFAULT_TABLE.addEventListener).toHaveBeenCalled();
    expect(cancelablePromise).toBeInstanceOf(Promise);
    expect(cancelablePromise).toHaveProperty('cancel');
  });
  it('Multiple cancel calls clean up subscription only once', () => {
    const cancelablePromise = makeCancelableTableEventPromise();
    cancelablePromise.cancel();
    cancelablePromise.cancel();
    expect(DEFAULT_TABLE.removeEventListener).toHaveBeenCalledTimes(1);
  });
  it('Timeout rejects promise and cleans up subscription', () => {
    const cancelablePromise = makeCancelableTableEventPromise();
    jest.runOnlyPendingTimers();
    expect.assertions(2);
    expect(DEFAULT_TABLE.removeEventListener).toHaveBeenCalledTimes(1);
    expect(cancelablePromise).rejects.not.toBeNull();
  });
  it('Cancel after timeout cleans up subscription only once', () => {
    const cancelablePromise = makeCancelableTableEventPromise();
    jest.runOnlyPendingTimers();
    cancelablePromise.cancel();
    expect(DEFAULT_TABLE.removeEventListener).toHaveBeenCalledTimes(1);
  });
});

describe('makeCancelableEventPromise', () => {
  const DEFAULT_EVENT = 'DEFAULT_EVENT';
  const DEFAULT_EMITTER = {
    removeEventListener: jest.fn(),
    addEventListener: jest.fn(() => DEFAULT_EMITTER.removeEventListener),
  };
  function makeCancelableEventPromise(
    table = DEFAULT_EMITTER,
    event = DEFAULT_EVENT,
    timeout = 0,
    matcher = undefined
  ) {
    const promise = TableUtils.makeCancelableEventPromise(table, event, {
      timeout,
      matcher,
    });
    promise.catch(() => null);
    return promise;
  }
  beforeAll(() => {
    jest.useFakeTimers();
  });
  afterAll(() => {
    jest.useRealTimers();
  });
  afterEach(() => {
    jest.clearAllTimers();
    DEFAULT_EMITTER.removeEventListener.mockClear();
  });

  it('Subscribes to a given event, returns a cancelable promise', () => {
    const cancelablePromise = makeCancelableEventPromise();
    expect(DEFAULT_EMITTER.addEventListener).toHaveBeenCalled();
    expect(cancelablePromise).toBeInstanceOf(Promise);
    expect(cancelablePromise).toHaveProperty('cancel');
  });
  it('Multiple cancel calls clean up subscription only once', () => {
    const cancelablePromise = makeCancelableEventPromise();
    cancelablePromise.cancel();
    cancelablePromise.cancel();
    expect(DEFAULT_EMITTER.removeEventListener).toHaveBeenCalledTimes(1);
  });
  it('Timeout rejects promise and cleans up subscription', () => {
    const cancelablePromise = makeCancelableEventPromise();
    jest.runOnlyPendingTimers();
    expect.assertions(2);
    expect(DEFAULT_EMITTER.removeEventListener).toHaveBeenCalledTimes(1);
    expect(cancelablePromise).rejects.not.toBeNull();
  });
  it('Cancel after timeout cleans up subscription only once', () => {
    const cancelablePromise = makeCancelableEventPromise();
    jest.runOnlyPendingTimers();
    cancelablePromise.cancel();
    expect(DEFAULT_EMITTER.removeEventListener).toHaveBeenCalledTimes(1);
  });
});

describe('converts filter type to appropriate string value for quick filters', () => {
  function testFilterType(filterType: FilterTypeValue, expectedResult: string) {
    expect(TableUtils.getFilterOperatorString(filterType)).toBe(expectedResult);
  }
  function testFilterTypeThrows(filterType: FilterTypeValue) {
    expect(() => TableUtils.getFilterOperatorString(filterType)).toThrow();
  }
  it('handles valid options correctly', () => {
    testFilterType(FilterType.eq, '=');
    testFilterType(FilterType.notEq, '!=');
    testFilterType(FilterType.greaterThan, '>');
    testFilterType(FilterType.greaterThanOrEqualTo, '>=');
    testFilterType(FilterType.lessThan, '<');
    testFilterType(FilterType.lessThanOrEqualTo, '<=');
    testFilterType(FilterType.contains, '~');
    testFilterType(FilterType.notContains, '!~');
  });
  it('throws for types without a shorthand string', () => {
    testFilterTypeThrows(FilterType.eqIgnoreCase);
    testFilterTypeThrows(FilterType.notEqIgnoreCase);
    testFilterTypeThrows(FilterType.startsWith);
    testFilterTypeThrows(FilterType.endsWith);
    testFilterTypeThrows(FilterType.in);
    testFilterTypeThrows(FilterType.inIgnoreCase);
    testFilterTypeThrows(FilterType.notIn);
    testFilterTypeThrows(FilterType.notInIgnoreCase);
    testFilterTypeThrows(FilterType.isTrue);
    testFilterTypeThrows(FilterType.isFalse);
    testFilterTypeThrows(FilterType.isNull);
    testFilterTypeThrows(FilterType.invoke);
    testFilterTypeThrows(FilterType.containsAny);
  });
});

describe('quote values', () => {
  function testQuoteValue(value: string, expectedValue: string) {
    expect(TableUtils.quoteValue(value)).toBe(expectedValue);
  }
  it('quotes unquoted values properly', () => {
    testQuoteValue('', '""');
    testQuoteValue('c', '"c"');
    testQuoteValue('hello', '"hello"');
  });
  it('does not add quotes if already quoted', () => {
    testQuoteValue('"c"', '"c"');
    testQuoteValue("'c'", "'c'");
    testQuoteValue("''", "''");
    testQuoteValue('""', '""');
    testQuoteValue('"hello"', '"hello"');
  });
});

describe('range operations', () => {
  function testIsRangeOperation(operation: string, expectedResult = true) {
    expect(TableUtils.isRangeOperation(operation)).toBe(expectedResult);
  }

  it('returns true for range operations', () => {
    testIsRangeOperation('<');
    testIsRangeOperation('<=');
    testIsRangeOperation('=<');
    testIsRangeOperation('>');
    testIsRangeOperation('>=');
    testIsRangeOperation('=>');
  });

  it('returns false for other operations', () => {
    testIsRangeOperation('!', false);
    testIsRangeOperation('!=', false);
    testIsRangeOperation('=', false);
    testIsRangeOperation('', false);
    testIsRangeOperation('!~', false);
    testIsRangeOperation('~', false);
  });
});

describe('Sorting', () => {
  function mockSort(index: number): Sort {
    return {
      column: { index, name: `name_${index}` },
    } as unknown as Sort;
  }

  const sortList = {
    empty: [] as Sort[],
    hasThree: [mockSort(333), mockSort(444), mockSort(999)],
  };

  describe('getSortIndex', () => {
    // sort, columnName, expected
    const testCases: [Sort[], ColumnName, number | null][] = [
      [sortList.empty, 'name_999', null],
      [sortList.hasThree, 'non-existing', null],
      [sortList.hasThree, 'name_999', 2],
    ];

    it.each(testCases)(
      'should return index of sort for matching column name: %s, %s',
      (sort, columnName, expected) => {
        expect(TableUtils.getSortIndex(sort, columnName)).toEqual(expected);
      }
    );
  });

  describe('getSortForColumn', () => {
    // sort, columnName, expected
    const testCases: [Sort[], ColumnName, Sort | null][] = [
      [sortList.empty, 'name_999', null],
      [sortList.hasThree, 'non-existing', null],
      [sortList.hasThree, 'name_999', sortList.hasThree[2]],
    ];

    it.each(testCases)(
      'should return sort for matching column name: %s, %s',
      (sort, columnName, expected) => {
        expect(TableUtils.getSortForColumn(sort, columnName)).toEqual(expected);
      }
    );
  });
});

describe('isTreeTable', () => {
  it('should return true if table is a TreeTable', () => {
    const table: TreeTable = {
      expand: jest.fn(),
      collapse: jest.fn(),
    } as unknown as TreeTable;

    expect(TableUtils.isTreeTable(table)).toBe(true);
  });

  it('should return false if table is not a TreeTable', () => {
    const table = null;
    expect(TableUtils.isTreeTable(table)).toBe(false);
  });
});

describe('makeNumberValue', () => {
  it('should return null if text is "null" or ""', () => {
    expect(TableUtils.makeNumberValue('null')).toBeNull();
    expect(TableUtils.makeNumberValue('')).toBeNull();
  });

  it('should return positive infinity if text is ∞, infinity, or inf', () => {
    expect(TableUtils.makeNumberValue('∞')).toBe(Number.POSITIVE_INFINITY);
    expect(TableUtils.makeNumberValue('infinity')).toBe(
      Number.POSITIVE_INFINITY
    );
    expect(TableUtils.makeNumberValue('inf')).toBe(Number.POSITIVE_INFINITY);
  });

  it('should return positive infinity if text is -∞, -infinity, or -inf', () => {
    expect(TableUtils.makeNumberValue('-∞')).toBe(Number.NEGATIVE_INFINITY);
    expect(TableUtils.makeNumberValue('-infinity')).toBe(
      Number.NEGATIVE_INFINITY
    );
    expect(TableUtils.makeNumberValue('-inf')).toBe(Number.NEGATIVE_INFINITY);
  });

  it('should return a number if text is a number', () => {
    expect(TableUtils.makeNumberValue('123')).toBe(123);
  });

  it('should throw an error if the text is not a number of any of the special values', () => {
    expect(() => TableUtils.makeNumberValue('test')).toThrowError(
      `Invalid number 'test'`
    );
  });
});

describe('makeBooleanValue', () => {
  const testMakeBooleanValue = (
    text: string,
    expectedValue: boolean | null,
    allowEmpty = false
  ) => {
    expect(TableUtils.makeBooleanValue(text, allowEmpty)).toBe(expectedValue);
  };

  it('should return null if text is empty and allowEmpty is true', () => {
    testMakeBooleanValue('', null, true);
  });

  it('should return null if text is "null"', () => {
    testMakeBooleanValue('null', null);
  });

  it('shouhld return false for different variations of false', () => {
    testMakeBooleanValue('0', false);
    testMakeBooleanValue('f', false);
    testMakeBooleanValue('fa', false);
    testMakeBooleanValue('fal', false);
    testMakeBooleanValue('fals', false);
    testMakeBooleanValue('false', false);
    testMakeBooleanValue('n', false);
    testMakeBooleanValue('no', false);
  });

  it('should return false for different variations of false', () => {
    testMakeBooleanValue('1', true);
    testMakeBooleanValue('t', true);
    testMakeBooleanValue('tr', true);
    testMakeBooleanValue('tru', true);
    testMakeBooleanValue('true', true);
    testMakeBooleanValue('y', true);
    testMakeBooleanValue('ye', true);
    testMakeBooleanValue('yes', true);
  });

  it('should throw an error if text is not one of the above listed values', () => {
    expect(() => TableUtils.makeBooleanValue('test')).toThrowError(
      `Invalid boolean 'test'`
    );
  });
});

describe('makeValue', () => {
  const testMakeValue = (
    columnType: string,
    text: string,
    expectedValue: unknown,
    timeZone = 'America/New_York'
  ) => {
    expect(tableUtils.makeValue(columnType, text, timeZone)).toEqual(
      expectedValue
    );
  };
  it('should return null if text is "null"', () => {
    testMakeValue('decimal', 'null', null);
  });

  it('should return text if columnType is string or char', () => {
    testMakeValue('char', 'test', 'test');
    testMakeValue('java.lang.Character', 'test', 'test');
    testMakeValue('java.lang.String', 'test', 'test');
  });

  it('should return a LongWrapper if columnType is long', () => {
    const expectedLongWrapper = {
      asNumber: expect.any(Function),
      valueOf: expect.any(Function),
      toString: expect.any(Function),
      ofString: expect.any(Function),
    };
    dh.LongWrapper = {
      asNumber: jest.fn(),
      valueOf: jest.fn(),
      toString: jest.fn(),
      ofString: jest.fn(
        (str: string): LongWrapper => ({
          asNumber: jest.fn(),
          valueOf: jest.fn(),
          toString: jest.fn(),
          ofString: jest.fn(),
        })
      ),
    };
    expect(
      tableUtils.makeValue('long', 'test', 'America/New_York')
    ).toMatchObject(expectedLongWrapper);
    expect(
      tableUtils.makeValue('java.lang.Long', 'test', 'America/New_York')
    ).toMatchObject(expectedLongWrapper);
  });

  it('should return a boolean value if columnType is boolean', () => {
    testMakeValue('boolean', '', null);
    testMakeValue('java.lang.Boolean', 'null', null);
    testMakeValue('boolean', 'true', true);
    testMakeValue('boolean', 'false', false);
  });

  it('should return a DateWrapper object if columnType is date', () => {
    const now = new Date(Date.now());
    const currentDate = DateUtils.makeDateWrapper(
      dh,
      'America/New_York',
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    const yesterday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1
    );
    const yesterdayDate = DateUtils.makeDateWrapper(
      dh,
      'America/New_York',
      yesterday.getFullYear(),
      yesterday.getMonth(),
      yesterday.getDate()
    );
    testMakeValue(
      'io.deephaven.db.tables.utils.DBDateTime',
      'today',
      currentDate
    );
    testMakeValue('io.deephaven.time.DateTime', 'null', null);
    testMakeValue(
      'com.illumon.iris.db.tables.utils.DBDateTime',
      'yesterday',
      yesterdayDate
    );
  });

  it('should return a number if columnType is number', () => {
    testMakeValue('int', '2', 2);
    testMakeValue('java.lang.Integer', '2', 2);
    testMakeValue('java.math.BigInteger', '2222222222222222', 2222222222222222);
    testMakeValue('short', '32767', 32767);
    testMakeValue('java.lang.Short', '32767', 32767);
    testMakeValue('byte', '127', 127);
    testMakeValue('java.lang.Byte', '127', 127);

    testMakeValue('double', '1.1111111111', 1.1111111111);
    testMakeValue('java.lang.Double', '1.1111111111', 1.1111111111);
    testMakeValue(
      'java.math.BigDecimal',
      '123.11111111111111',
      123.11111111111111
    );
    testMakeValue('float', '1.111111111', 1.111111111);
    testMakeValue('java.lang.Float', '1.111111111', 1.111111111);
  });

  it('returns null if the column type does not match any of the types', () => {
    testMakeValue('invalid_type', 'test', null);
  });
});

describe('getFilterText', () => {
  it('should return the filter text', () => {
    const filter = makeFilterCondition();
    filter.toString = jest.fn(() => 'text');
    expect(TableUtils.getFilterText(filter as FilterCondition)).toBe('text');
  });

  it('should return null if filter is null', () => {
    expect(TableUtils.getFilterText()).toBeNull();
    expect(TableUtils.getFilterText(null)).toBeNull();
  });
});

describe('getFilterTypes', () => {
  const testGetFilterTypes = (
    columnTypes: string[],
    expectedArray: FilterTypeValue[]
  ) => {
    columnTypes.forEach(element => {
      expect(TableUtils.getFilterTypes(element)).toEqual(expectedArray);
    });
  };

  it('should return the valid filter types for boolean column type', () => {
    const columnTypes = ['boolean', 'java.lang.Boolean'];
    testGetFilterTypes(columnTypes, ['isTrue', 'isFalse', 'isNull']);
  });

  it('should return the valid filter types for char, number, or date column type', () => {
    const columnTypes = [
      'char',
      'java.lang.Character',
      'int',
      'java.lang.Integer',
      'java.math.BigInteger',
      'long',
      'java.lang.Long',
      'short',
      'java.lang.Short',
      'byte',
      'java.lang.Byte',
      'double',
      'java.lang.Double',
      'java.math.BigDecimal',
      'float',
      'java.lang.Float',
      'io.deephaven.db.tables.utils.DBDateTime',
      'io.deephaven.time.DateTime',
      'com.illumon.iris.db.tables.utils.DBDateTime',
    ];
    const expectedArray: FilterTypeValue[] = [
      'eq',
      'notEq',
      'greaterThan',
      'greaterThanOrEqualTo',
      'lessThan',
      'lessThanOrEqualTo',
    ];
    testGetFilterTypes(columnTypes, expectedArray);
  });

  it('should return the valid filter types for text column type', () => {
    const columnTypes = ['java.lang.String'];
    const expectedArray: FilterTypeValue[] = [
      'eq',
      'eqIgnoreCase',
      'notEq',
      'notEqIgnoreCase',
      'contains',
      'notContains',
      'startsWith',
      'endsWith',
    ];
    testGetFilterTypes(columnTypes, expectedArray);
  });

  it('should return an empty array if the column type is not one of the types listed above', () => {
    testGetFilterTypes(['test'], []);
  });
});

describe('makeColumnSort', () => {
  const testMakeColumnSort = (
    columns: readonly Column[],
    columnIndex: number,
    direction: SortDirection,
    isAbs: boolean,
    expectedValue: SortDescriptor | null
  ) => {
    expect(
      TableUtils.makeColumnSort(columns, columnIndex, direction, isAbs)
    ).toEqual(expectedValue);
  };

  it('should return null if columnIndex is less than 0, or columnIndex is greater than or equal to columns.length', () => {
    const columns = makeColumns();
    testMakeColumnSort(columns, -1, 'ASC', true, null);
    testMakeColumnSort(columns, 6, 'ASC', true, null);
  });

  it('should return null if direction is null', () => {
    const columns = makeColumns();
    testMakeColumnSort(columns, 0, null, true, null);
  });

  it('should return an ascending sort if direction is ASC', () => {
    const columns = makeColumns();
    const expectedValue: SortDescriptor = {
      column: expect.objectContaining({
        name: columns[0].name,
      }),
      direction: 'ASC',
      isAbs: true,
    };
    testMakeColumnSort(columns, 0, 'ASC', true, expectedValue);
  });

  it('should return an descending sort if direction is DESC', () => {
    const columns = makeColumns();
    const expectedValue: SortDescriptor = {
      column: expect.objectContaining({
        name: columns[1].name,
      }),
      direction: 'DESC',
      isAbs: false,
    };
    testMakeColumnSort(columns, 1, 'DESC', false, expectedValue);
  });

  it('should return the default sort if direction is REVERSE', () => {
    const columns = makeColumns();
    const expectedValue: SortDescriptor = {
      column: expect.objectContaining({
        name: columns[2].name,
      }),
      direction: 'REVERSE',
      isAbs: true,
    };
    testMakeColumnSort(columns, 2, 'REVERSE', true, expectedValue);
  });
});

describe('sortColumns', () => {
  it('should sort the columns in ascending order based on column name', () => {
    const columns = makeColumns();
    expect(TableUtils.sortColumns(columns, true)).toEqual(columns);
  });

  it('should sort the columns in descending order based on column name', () => {
    const columns = makeColumns();
    const reversed = columns.reverse();

    expect(TableUtils.sortColumns(columns, false)).toEqual(reversed);
  });
});

describe('getNextSort', () => {
  const testGetNextSort = (
    columns: readonly Column[],
    sorts: readonly Sort[],
    columnIndex: number,
    expectedValue
  ) => {
    expect(TableUtils.getNextSort(columns, sorts, columnIndex)).toEqual(
      expectedValue
    );
  };
  it('should return null if columnIndex is out of range', () => {
    const columns = makeColumns();
    testGetNextSort(columns, [], -1, null);
    testGetNextSort(columns, [], 10, null);
  });
});

describe('sortColumn', () => {
  const testSortColumn = (
    sorts: readonly Sort[],
    columns: readonly Column[],
    modelColumn: number,
    direction: SortDirection,
    isAbs: boolean,
    addToExisting: boolean,
    expectedValue
  ) => {
    expect(
      TableUtils.sortColumn(
        sorts,
        columns,
        modelColumn,
        direction,
        isAbs,
        addToExisting
      )
    ).toEqual(expectedValue);
  };

  it('should return an empty array if columnIndex is out of range', () => {
    const columns = makeColumns();
    testSortColumn([], columns, -1, 'ASC', true, true, []);
    testSortColumn([], columns, 10, 'ASC', true, true, []);
  });

  it('applies sort properly', () => {
    const columns = makeColumns();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const table: Table = new (dh as any).Table({ columns });
    let tableSorts: SortDescriptor[] = [];

    expect(table).not.toBe(null);
    expect(table.sort.length).toBe(0);

    tableSorts = TableUtils.sortColumn(
      tableSorts,
      columns,
      0,
      'ASC',
      true,
      true
    );
    table.applySort(irisGridTestUtils.hydrateSort(tableSorts, columns));
    expect(table.sort.length).toBe(1);
    expect(table.sort[0].column).toBe(columns[0]);
    expect(table.sort[0].direction).toBe(TableUtils.sortDirection.ascending);
    expect(table.sort[0].isAbs).toBe(true);

    tableSorts = TableUtils.sortColumn(
      tableSorts,
      columns,
      3,
      'ASC',
      false,
      true
    );
    table.applySort(irisGridTestUtils.hydrateSort(tableSorts, columns));
    expect(table.sort.length).toBe(2);
    expect(table.sort[0].column).toBe(columns[0]);
    expect(table.sort[0].direction).toBe(TableUtils.sortDirection.ascending);
    expect(table.sort[0].isAbs).toBe(true);
    expect(table.sort[1].column).toBe(columns[3]);
    expect(table.sort[1].direction).toBe(TableUtils.sortDirection.ascending);
    expect(table.sort[1].isAbs).toBe(false);

    tableSorts = TableUtils.sortColumn(
      tableSorts,
      columns,
      0,
      'DESC',
      false,
      true
    );
    table.applySort(irisGridTestUtils.hydrateSort(tableSorts, columns));
    expect(table.sort.length).toBe(2);
    expect(table.sort[0].column).toBe(columns[3]);
    expect(table.sort[0].direction).toBe(TableUtils.sortDirection.ascending);
    expect(table.sort[0].isAbs).toBe(false);
    expect(table.sort[1].column).toBe(columns[0]);
    expect(table.sort[1].direction).toBe(TableUtils.sortDirection.descending);
    expect(table.sort[1].isAbs).toBe(false);

    tableSorts = TableUtils.sortColumn(
      tableSorts,
      columns,
      3,
      'DESC',
      false,
      false
    );
    table.applySort(irisGridTestUtils.hydrateSort(tableSorts, columns));
    expect(table.sort.length).toBe(1);
    expect(table.sort[0].column).toBe(columns[3]);
    expect(table.sort[0].direction).toBe(TableUtils.sortDirection.descending);
    expect(table.sort[0].isAbs).toBe(false);
  });
});

describe('getNormalizedType', () => {
  const testGetNormalizedType = (
    columnType: string | null,
    expectedValue: DataType
  ) => {
    expect(TableUtils.getNormalizedType(columnType)).toBe(expectedValue);
  };

  it('returns the boolean data type for boolean column type', () => {
    testGetNormalizedType('boolean', 'boolean');
    testGetNormalizedType('java.lang.Boolean', 'boolean');
  });

  it('returns the character data type for character column type', () => {
    testGetNormalizedType('char', 'char');
    testGetNormalizedType('java.lang.Character', 'char');
  });

  it('returns the string data type for string column type', () => {
    testGetNormalizedType('string', 'string');
    testGetNormalizedType('java.lang.String', 'string');
  });

  it('returns the date time data type for date time column type', () => {
    testGetNormalizedType(
      'io.deephaven.db.tables.utils.DBDateTime',
      'datetime'
    );
    testGetNormalizedType('io.deephaven.time.DateTime', 'datetime');
    testGetNormalizedType(
      'com.illumon.iris.db.tables.utils.DBDateTime',
      'datetime'
    );
    testGetNormalizedType('datetime', 'datetime');
  });

  it('returns the decimal data type for double, float, and bigdecimal column type', () => {
    testGetNormalizedType('double', 'decimal');
    testGetNormalizedType('java.lang.Double', 'decimal');
    testGetNormalizedType('float', 'decimal');
    testGetNormalizedType('java.lang.Float', 'decimal');
    testGetNormalizedType('java.math.BigDecimal', 'decimal');
    testGetNormalizedType('decimal', 'decimal');
  });

  it('returns the int data type for int, long, short, byte, and biginteger column type', () => {
    testGetNormalizedType('int', 'int');
    testGetNormalizedType('java.lang.Integer', 'int');
    testGetNormalizedType('long', 'int');
    testGetNormalizedType('java.lang.Long', 'int');
    testGetNormalizedType('short', 'int');
    testGetNormalizedType('java.lang.Short', 'int');
    testGetNormalizedType('byte', 'int');
    testGetNormalizedType('java.lang.Byte', 'int');
    testGetNormalizedType('java.math.BigInteger', 'int');
  });

  it('returns unknown for any unknown column type', () => {
    testGetNormalizedType('test', 'unknown');
    testGetNormalizedType('unknown', 'unknown');
    testGetNormalizedType(null, 'unknown');
  });
});

describe('isBigDecimalType', () => {
  it('should return true if the column type is big decimal', () => {
    expect(TableUtils.isBigDecimalType('java.math.BigDecimal')).toBe(true);
  });

  it('should return false if column type is not big decimal', () => {
    expect(TableUtils.isBigDecimalType('test')).toBe(false);
  });
});

describe('isBigIntegerType', () => {
  it('should return true if the column type is big integer', () => {
    expect(TableUtils.isBigIntegerType('java.math.BigInteger')).toBe(true);
  });

  it('should return false if column type is not big integer', () => {
    expect(TableUtils.isBigIntegerType('test')).toBe(false);
  });
});

describe('isArrayType', () => {
  it('should return true for array types', () => {
    expect(TableUtils.isArrayType('int[]')).toBe(true);
    expect(TableUtils.isArrayType('java.lang.String[]')).toBe(true);
    expect(TableUtils.isArrayType('double[]')).toBe(true);
  });

  it('should return false for non-array types', () => {
    expect(TableUtils.isArrayType('int')).toBe(false);
    expect(TableUtils.isArrayType('java.lang.String')).toBe(false);
    expect(TableUtils.isArrayType('double')).toBe(false);
  });
});

describe('getBaseType', () => {
  it('should return the base column type', () => {
    expect(TableUtils.getBaseType('test')).toBe('test');
    expect(TableUtils.getBaseType('test1[]test2')).toBe('test1');
  });
});

describe('isCompatibleType', () => {
  it('should return true if two types are compatible', () => {
    expect(TableUtils.isCompatibleType('boolean', 'java.lang.Boolean')).toBe(
      true
    );
    expect(TableUtils.isCompatibleType()).toBe(true);
    expect(TableUtils.isCompatibleType('int', 'long')).toBe(true);
  });

  it('should return false if two types are not compatible', () => {
    expect(TableUtils.isCompatibleType('boolean', 'int')).toBe(false);
    expect(TableUtils.isCompatibleType('boolean')).toBe(false);
    expect(TableUtils.isCompatibleType('int', 'double')).toBe(false);
  });
});
