import dh from '@deephaven/jsapi-shim';
import type { dh as DhType } from '@deephaven/jsapi-types';
import { Formatter } from '@deephaven/jsapi-utils';
import { GridRange } from '@deephaven/grid';
import IrisGridTableModelTemplate from './IrisGridTableModelTemplate';
import IrisGridTestUtils from './IrisGridTestUtils';
import IrisGridUtils from './IrisGridUtils';
import AggregationOperation from './sidebar/aggregations/AggregationOperation';
import { type UITotalsTableConfig } from './CommonTypes';

const irisGridTestUtils = new IrisGridTestUtils(dh);

// ─── helpers ──────────────────────────────────────────────────────────────────

function makeModel(
  columns = irisGridTestUtils.makeColumns(3),
  size = 10
): IrisGridTableModelTemplate {
  const table = irisGridTestUtils.makeTable({ columns, size });
  return new IrisGridTableModelTemplate(dh, table as never, new Formatter(dh));
}

/** Build a minimal viewport-subscription mock for createViewportSubscription. */
function makeSubscriptionMock(
  rows: { get: (col: DhType.Column) => unknown }[],
  offset = 0
) {
  const getViewportData = jest.fn().mockResolvedValue({ rows, offset });
  const close = jest.fn();
  return { getViewportData, close };
}

// ─── selectionKeyColumnIndices ────────────────────────────────────────────────

describe('selectionKeyColumnIndices', () => {
  it('returns [] when getAttribute is absent', () => {
    const model = makeModel();
    expect(model.selectionKeyColumnIndices).toEqual([]);
  });

  it('returns [] when keyColumns attribute is empty', () => {
    const model = makeModel();
    (model.table as DhType.Table & { getAttribute: jest.Mock }).getAttribute =
      jest.fn(() => '');
    expect(model.selectionKeyColumnIndices).toEqual([]);
  });

  it('returns column indices matching the keyColumns attribute', () => {
    const columns = irisGridTestUtils.makeColumns(3);
    const model = makeModel(columns);
    // columns are named '0', '1', '2' by default
    (model.table as DhType.Table & { getAttribute: jest.Mock }).getAttribute =
      jest.fn((attr: string) => (attr === 'keyColumns' ? '0, 2' : null));
    expect(model.selectionKeyColumnIndices).toEqual([0, 2]);
  });

  it('throws when a named key column is not found', () => {
    const model = makeModel();
    (model.table as DhType.Table & { getAttribute: jest.Mock }).getAttribute =
      jest.fn(() => 'nonExistentColumn');
    expect(() => model.selectionKeyColumnIndices).toThrow(
      'Selection key column not found'
    );
  });
});

// ─── hasUniqueSelectionKeys ───────────────────────────────────────────────────

describe('hasUniqueSelectionKeys', () => {
  it('returns false when getAttribute is absent', () => {
    expect(makeModel().hasUniqueSelectionKeys).toBe(false);
  });

  it('returns true when uniqueKeys attribute is "true"', () => {
    const model = makeModel();
    (model.table as DhType.Table & { getAttribute: jest.Mock }).getAttribute =
      jest.fn((attr: string) => (attr === 'uniqueKeys' ? 'true' : null));
    expect(model.hasUniqueSelectionKeys).toBe(true);
  });

  it('returns false when uniqueKeys attribute is anything other than "true"', () => {
    const model = makeModel();
    (model.table as DhType.Table & { getAttribute: jest.Mock }).getAttribute =
      jest.fn(() => 'false');
    expect(model.hasUniqueSelectionKeys).toBe(false);
  });
});

// ─── isViewportPending ────────────────────────────────────────────────────────

describe('isViewportPending', () => {
  function makeLoadedModel(
    size: number,
    viewportBottom: number,
    loadedRowCount: number
  ): IrisGridTableModelTemplate {
    const columns = irisGridTestUtils.makeColumns(3);
    const model = makeModel(columns, size);
    model.viewport = { top: 0, bottom: viewportBottom, columns };
    model.viewportData = {
      offset: 0,
      rows: Array.from({ length: loadedRowCount }, () => ({
        data: new Map(columns.map(c => [c.index, { value: 'x' }])),
      })),
    };
    return model;
  }

  it('is pending before any data is loaded', () => {
    const model = makeModel();
    expect(model.isViewportPending).toBe(true);
  });

  it('is not pending when every table row is loaded and the viewport extends past the end of the table', () => {
    expect(makeLoadedModel(13, 40, 13).isViewportPending).toBe(false);
  });

  it('is pending when rows that exist in the table have not loaded yet', () => {
    expect(makeLoadedModel(13, 40, 5).isViewportPending).toBe(true);
    expect(makeLoadedModel(1000, 40, 20).isViewportPending).toBe(true);
  });

  it('is not pending when the loaded rows cover the viewport of a large table', () => {
    expect(makeLoadedModel(1000, 40, 41).isViewportPending).toBe(false);
  });
});

// ─── createFilteredByKeysTable ────────────────────────────────────────────────

describe('createFilteredByKeysTable', () => {
  let model: IrisGridTableModelTemplate;

  beforeEach(() => {
    const columns = irisGridTestUtils.makeColumns(3);
    model = makeModel(columns);
    (model.table as DhType.Table & { getAttribute: jest.Mock }).getAttribute =
      jest.fn((attr: string) => (attr === 'keyColumns' ? '0' : null));
    // Mock applyFilter to avoid waiting for filterchanged event
    model.tableUtils.applyFilter = jest.fn().mockResolvedValue(undefined);
  });

  it('copies the table', async () => {
    await model.createFilteredByKeysTable(new Map(), false);
    expect((model.table as DhType.Table).copy).toHaveBeenCalled();
  });

  it('calls applyFilter with a never-match filter for an empty non-inverted selection', async () => {
    await model.createFilteredByKeysTable(new Map(), false);
    expect(model.tableUtils.applyFilter).toHaveBeenCalledTimes(1);
  });

  it('does NOT call applyFilter when keyValues is empty and inverted (select all)', async () => {
    await model.createFilteredByKeysTable(new Map(), true);
    expect(model.tableUtils.applyFilter).not.toHaveBeenCalled();
  });

  it('calls applyFilter with the key filter for a non-inverted selection', async () => {
    const keyValues = new Map([['[0]', [0]]]);
    await model.createFilteredByKeysTable(keyValues, false);
    expect(model.tableUtils.applyFilter).toHaveBeenCalledTimes(1);
    // filter should be the key filter (non-inverted), not its negation
    const [, filter] = (model.tableUtils.applyFilter as jest.Mock).mock
      .calls[0];
    expect(filter).toHaveLength(1);
  });

  it('calls applyFilter with a negated filter for an inverted selection', async () => {
    const keyValues = new Map([['[1]', [1]]]);
    await model.createFilteredByKeysTable(keyValues, true);
    expect(model.tableUtils.applyFilter).toHaveBeenCalledTimes(1);
  });

  it('returns the table copy', async () => {
    const result = await model.createFilteredByKeysTable(new Map(), false);
    // makeTable copies return the same table instance in our test setup
    expect(result).toBeDefined();
  });
});

// ─── fetchKeyValuesForRowRanges ───────────────────────────────────────────────

describe('fetchKeyValuesForRowRanges', () => {
  let model: IrisGridTableModelTemplate;

  beforeEach(() => {
    const columns = irisGridTestUtils.makeColumns(3);
    model = makeModel(columns);
    (model.table as DhType.Table & { getAttribute: jest.Mock }).getAttribute =
      jest.fn((attr: string) => (attr === 'keyColumns' ? '0' : null));
  });

  /** Installs a viewport subscription that returns one row per index in [first, last]. */
  function installEnvelopeSubscription(
    first: number,
    last: number
  ): ReturnType<typeof makeSubscriptionMock> {
    const rows: { get: (col: DhType.Column) => unknown }[] = [];
    for (let r = first; r <= last; r += 1) {
      const rowIndex = r;
      rows.push({
        get: (col: DhType.Column) => (col.index === 0 ? rowIndex : 'x'),
      });
    }
    const sub = makeSubscriptionMock(rows, first);
    (
      model.table as DhType.Table & { createViewportSubscription: jest.Mock }
    ).createViewportSubscription = jest.fn(() => sub);
    return sub;
  }

  it('subscribes to the envelope of the requested ranges', async () => {
    installEnvelopeSubscription(1, 100);
    await model.fetchKeyValuesForRowRanges([
      new GridRange(null, 1, null, 1),
      new GridRange(null, 100, null, 100),
    ]);
    const tableWithSub = model.table as DhType.Table & {
      createViewportSubscription: jest.Mock;
    };
    expect(tableWithSub.createViewportSubscription).toHaveBeenCalledWith({
      rows: { first: 1, last: 100 },
      columns: [model.columns[0]],
    });
  });

  it('single contiguous range returns every row in the range', async () => {
    installEnvelopeSubscription(5, 7);
    const result = await model.fetchKeyValuesForRowRanges([
      new GridRange(null, 5, null, 7),
    ]);
    expect(result.size).toBe(3);
    expect(result.get(JSON.stringify([5]))).toEqual([5]);
    expect(result.get(JSON.stringify([6]))).toEqual([6]);
    expect(result.get(JSON.stringify([7]))).toEqual([7]);
  });

  it('filters envelope rows that fall between disjoint ranges', async () => {
    // Envelope 1..100 covers all intermediate rows; only rows 1 and 100 should
    // survive the range-membership filter.
    installEnvelopeSubscription(1, 100);
    const result = await model.fetchKeyValuesForRowRanges([
      new GridRange(null, 1, null, 1),
      new GridRange(null, 100, null, 100),
    ]);
    expect(result.size).toBe(2);
    expect(result.has(JSON.stringify([1]))).toBe(true);
    expect(result.has(JSON.stringify([100]))).toBe(true);
  });

  it('normalizes reverse-ordered ranges when computing the envelope', async () => {
    installEnvelopeSubscription(1, 100);
    await model.fetchKeyValuesForRowRanges([
      new GridRange(null, 100, null, 100),
      new GridRange(null, 1, null, 1),
    ]);
    const tableWithSub = model.table as DhType.Table & {
      createViewportSubscription: jest.Mock;
    };
    expect(tableWithSub.createViewportSubscription).toHaveBeenCalledWith({
      rows: { first: 1, last: 100 },
      columns: [model.columns[0]],
    });
  });

  it('normalizes a range whose startRow > endRow', async () => {
    installEnvelopeSubscription(3, 5);
    const result = await model.fetchKeyValuesForRowRanges([
      new GridRange(null, 5, null, 3),
    ]);
    // Rows 3, 4, 5 should all pass range-membership (low=3, high=5).
    expect(result.size).toBe(3);
  });

  it('returns an empty map when ranges is empty', async () => {
    const sub = installEnvelopeSubscription(0, 0);
    const result = await model.fetchKeyValuesForRowRanges([]);
    expect(result.size).toBe(0);
    expect(sub.getViewportData).not.toHaveBeenCalled();
  });

  it('returns an empty map when every range has a null startRow', async () => {
    const sub = installEnvelopeSubscription(0, 0);
    const result = await model.fetchKeyValuesForRowRanges([
      new GridRange(null, null, null, null),
    ]);
    expect(result.size).toBe(0);
    expect(sub.getViewportData).not.toHaveBeenCalled();
  });

  it('closes the subscription even if getViewportData throws', async () => {
    const sub = installEnvelopeSubscription(0, 1);
    sub.getViewportData.mockRejectedValueOnce(new Error('network error'));
    await expect(
      model.fetchKeyValuesForRowRanges([new GridRange(null, 0, null, 1)])
    ).rejects.toThrow();
    expect(sub.close).toHaveBeenCalled();
  });
});

// ─── snapshotByKeys ───────────────────────────────────────────────────────────

describe('snapshotByKeys', () => {
  let model: IrisGridTableModelTemplate;
  let filteredSubMock: ReturnType<typeof makeSubscriptionMock>;

  beforeEach(() => {
    const columns = irisGridTestUtils.makeColumns(3);
    model = makeModel(columns, 5);
    (model.table as DhType.Table & { getAttribute: jest.Mock }).getAttribute =
      jest.fn((attr: string) => (attr === 'keyColumns' ? '0' : null));
    model.tableUtils.applyFilter = jest.fn().mockResolvedValue(undefined);

    filteredSubMock = makeSubscriptionMock([
      { get: (_col: DhType.Column) => 'a' },
      { get: (_col: DhType.Column) => 'b' },
    ]);
    // The filtered table (copy) gets the viewport subscription
    const copyTable = {
      size: 2,
      createViewportSubscription: jest.fn(() => filteredSubMock),
      close: jest.fn(),
    };
    (model.table as DhType.Table & { copy: jest.Mock }).copy = jest.fn(() =>
      Promise.resolve(copyTable)
    );
  });

  it('returns [] for an empty non-inverted selection', async () => {
    const result = await model.snapshotByKeys(model.columns, new Map(), false);
    expect(result).toEqual([]);
  });

  it('returns header row only when includeHeaders=true and empty selection', async () => {
    const result = await model.snapshotByKeys(
      model.columns,
      new Map(),
      false,
      true
    );
    expect(result).toEqual([model.columns.map(c => c.name)]);
  });

  it('returns rows for a non-empty selection', async () => {
    const keyValues = new Map([['[0]', [0]]]);
    const result = await model.snapshotByKeys(model.columns, keyValues, false);
    expect(result).toHaveLength(2); // 2 rows from filteredSubMock
  });

  it('includes a header row when includeHeaders=true', async () => {
    const keyValues = new Map([['[0]', [0]]]);
    const result = await model.snapshotByKeys(
      model.columns,
      keyValues,
      false,
      true
    );
    expect(result[0]).toEqual(model.columns.map(c => c.name));
    expect(result).toHaveLength(3); // 1 header + 2 data rows
  });

  it('limits rows to maxRows via the viewport last row', async () => {
    const keyValues = new Map([['[0]', [0]]]);
    await model.snapshotByKeys(
      model.columns,
      keyValues,
      false,
      false,
      v => v,
      1
    );
    const copyTable = (model.table as DhType.Table & { copy: jest.Mock }).copy
      .mock.results[0].value;
    const resolvedCopy = await copyTable;
    expect(resolvedCopy.createViewportSubscription).toHaveBeenCalledWith(
      expect.objectContaining({ rows: { first: 0, last: 0 } })
    );
  });

  it('throws when maxRows < 1', async () => {
    await expect(
      model.snapshotByKeys(
        model.columns,
        new Map([['[0]', [0]]]),
        false,
        false,
        v => v,
        0
      )
    ).rejects.toThrow('maxRows must be at least 1');
  });

  it('closes the filtered table in the finally block', async () => {
    const keyValues = new Map([['[0]', [0]]]);
    await model.snapshotByKeys(model.columns, keyValues, false);
    const copyTable = await (model.table as DhType.Table & { copy: jest.Mock })
      .copy.mock.results[0].value;
    expect(copyTable.close).toHaveBeenCalled();
  });

  it('closes the filtered table even when getViewportData throws', async () => {
    filteredSubMock.getViewportData.mockRejectedValueOnce(
      new Error('viewport error')
    );
    const keyValues = new Map([['[0]', [0]]]);
    await expect(
      model.snapshotByKeys(model.columns, keyValues, false)
    ).rejects.toThrow();
    const copyTable = await (model.table as DhType.Table & { copy: jest.Mock })
      .copy.mock.results[0].value;
    expect(copyTable.close).toHaveBeenCalled();
  });
});

// ─── textSnapshotByKeys ───────────────────────────────────────────────────────

describe('textSnapshotByKeys', () => {
  let model: IrisGridTableModelTemplate;

  beforeEach(() => {
    model = makeModel(irisGridTestUtils.makeColumns(2), 5);
    (model.table as DhType.Table & { getAttribute: jest.Mock }).getAttribute =
      jest.fn((attr: string) => (attr === 'keyColumns' ? '0' : null));
    model.tableUtils.applyFilter = jest.fn().mockResolvedValue(undefined);

    const subMock = makeSubscriptionMock([
      { get: (col: DhType.Column) => `r0c${col.index}` },
      { get: (col: DhType.Column) => `r1c${col.index}` },
    ]);
    const copyTable = {
      size: 2,
      createViewportSubscription: jest.fn(() => subMock),
      close: jest.fn(),
    };
    (model.table as DhType.Table & { copy: jest.Mock }).copy = jest.fn(() =>
      Promise.resolve(copyTable)
    );
  });

  it('returns tab/newline-delimited text', async () => {
    const keyValues = new Map([['[0]', [0]]]);
    const result = await model.textSnapshotByKeys(
      model.columns,
      keyValues,
      false,
      false,
      (v: unknown) => String(v)
    );
    // two rows, two columns → "r0c0\tr0c1\nr1c0\tr1c1"
    expect(result).toBe('r0c0\tr0c1\nr1c0\tr1c1');
  });

  it('prepends a header row when includeHeaders=true', async () => {
    const keyValues = new Map([['[0]', [0]]]);
    const result = await model.textSnapshotByKeys(
      model.columns,
      keyValues,
      false,
      true,
      (v: unknown) => String(v)
    );
    const lines = result.split('\n');
    expect(lines[0]).toBe(model.columns.map(c => c.name).join('\t'));
    expect(lines).toHaveLength(3); // 1 header + 2 data rows
  });

  it('returns empty string for an empty non-inverted selection', async () => {
    const result = await model.textSnapshotByKeys(
      model.columns,
      new Map(),
      false
    );
    expect(result).toBe('');
  });
});

describe('copyTotalsData', () => {
  let model: IrisGridTableModelTemplate;

  function makeTotalsData(
    rows: { get: (col: DhType.Column) => unknown }[]
  ): DhType.ViewportData {
    return {
      columns: model.columns,
      rows: rows.map(row => ({ ...row, getFormat: () => null })),
    } as unknown as DhType.ViewportData;
  }

  beforeEach(() => {
    model = makeModel(irisGridTestUtils.makeColumns(2), 5);
    model.totals = {
      operationMap: {},
      operationOrder: [AggregationOperation.SUM],
      showOnTop: true,
      defaultOperation: AggregationOperation.SUM,
    } as unknown as UITotalsTableConfig;
  });

  it('stores the totals row values', () => {
    model.copyTotalsData(makeTotalsData([{ get: col => col.index + 10 }]));

    expect(model.valueForCell(0, 0)).toBe(10);
    expect(model.valueForCell(1, 0)).toBe(11);
  });

  it('clears previous totals when the totals table has no rows', () => {
    model.copyTotalsData(makeTotalsData([{ get: col => col.index + 10 }]));
    expect(model.textForCell(0, 0)).not.toBe('');

    model.copyTotalsData(makeTotalsData([]));

    expect(model.valueForCell(0, 0)).toBeUndefined();
    expect(model.valueForCell(1, 0)).toBeUndefined();
    expect(model.textForCell(0, 0)).toBe('');
  });
});

describe('compact totals', () => {
  const { AVG, SUM } = AggregationOperation;
  const TOTALS_CONFIG: UITotalsTableConfig = {
    operationMap: { '0': [SUM], '1': [SUM, AVG], '2': [AVG] },
    operationOrder: [SUM, AVG],
    showOnTop: true,
    compactLayout: true,
    labelStyle: 'full',
    defaultOperation: AggregationOperation.SKIP,
  };
  const TOTALS_VALUES: Record<string, number> = {
    '0': 10,
    '1__Sum': 11,
    '1__Avg': 21,
    '2': 22,
  };

  let model: IrisGridTableModelTemplate;
  let totalsTable: DhType.TotalsTable;

  function copyTotals(): void {
    model.copyTotalsData({
      columns: Object.keys(TOTALS_VALUES).map(name => ({ name })),
      rows: [
        {
          get: (col: DhType.Column) => TOTALS_VALUES[col.name],
          getFormat: () => null,
        },
      ],
    } as unknown as DhType.ViewportData);
  }

  beforeEach(async () => {
    model = makeModel(irisGridTestUtils.makeColumns(3), 5);
    totalsTable = {
      columns: Object.keys(TOTALS_VALUES).map(name => ({ name, type: 'int' })),
      close: jest.fn(),
    } as unknown as DhType.TotalsTable;
    model.table.getTotalsTable = jest.fn(() => Promise.resolve(totalsTable));
    model.totalsConfig = TOTALS_CONFIG;
    await model.totalsTablePromise;
    copyTotals();
  });

  it('shows the default operation on columns without their own operations', async () => {
    model.totalsConfig = {
      ...TOTALS_CONFIG,
      operationMap: {},
      operationOrder: [SUM],
      defaultOperation: SUM,
    };
    await model.totalsTablePromise;
    // The default operation doesn't apply to column 2, so it has no value
    model.copyTotalsData({
      columns: [{ name: '0' }, { name: '1' }],
      rows: [
        {
          get: (col: DhType.Column) => (col.name === '0' ? 10 : 11),
          getFormat: () => null,
        },
      ],
    } as unknown as DhType.ViewportData);

    expect(model.floatingTopRowCount).toBe(1);
    expect([0, 1].map(x => model.valueForCell(x, 0))).toEqual([10, 11]);
    expect(model.totalsLabelsForCell(0, 0)).toEqual([SUM, 'Σ']);
    expect(model.tooltipForCell(1, 0)).toBe('Sum of 1');
    expect(model.totalsLabelsForCell(2, 0)).toBeNull();
    expect(model.tooltipForCell(2, 0)).toBeNull();
  });

  it('shows different operations in the same row and leaves free cells blank', () => {
    expect(model.floatingTopRowCount).toBe(2);
    expect(model.rowCount).toBe(7);
    expect([0, 1, 2].map(x => model.valueForCell(x, 0))).toEqual([
      10,
      11,
      undefined,
    ]);
    expect([0, 1, 2].map(x => model.valueForCell(x, 1))).toEqual([
      undefined,
      21,
      22,
    ]);
  });

  it('labels each populated cell, and names the operation and column on hover', () => {
    expect(model.totalsLabelsForCell(1, 1)).toEqual([AVG, 'μ']);
    expect(model.totalsLabelsForCell(0, 1)).toBeNull();
    expect(model.totalsLabelsForCell(0, 2)).toBeNull();
    expect(model.tooltipForCell(1, 1)).toBe('Avg of 1');
    expect(model.textForRowFooter(0)).toBe('');
  });

  it('copies rows with headers without an empty footer field', async () => {
    // Only the totals rows are copied, so the subscription isn't read
    Object.assign(model, { subscription: {} });
    const rows = await model.snapshot([new GridRange(0, 0, 2, 1)], true);
    expect(rows.map(row => row.length)).toEqual([3, 3, 3]);
    expect(rows[2]).toEqual([undefined, 21, 22]);
  });

  it('copies only the value of a cell', () => {
    expect(model.textForCell(1, 1)).toBe('21');
  });

  it('changes the layout and labels without getting a new totals table', () => {
    model.totalsConfig = { ...TOTALS_CONFIG, labelStyle: 'none' };
    expect(model.totalsLabelsForCell(1, 1)).toBeNull();
    expect(model.tooltipForCell(1, 1)).toBe('Avg of 1');

    model.totalsConfig = { ...TOTALS_CONFIG, compactLayout: false };
    expect(model.valueForCell(2, 0)).toBeUndefined();
    expect(model.valueForCell(1, 1)).toBe(21);
    expect(model.totalsLabelsForCell(1, 1)).toBeNull();
    expect(model.textForRowFooter(0)).toBe(SUM);

    expect(model.table.getTotalsTable).toHaveBeenCalledTimes(1);
    expect(totalsTable.close).not.toHaveBeenCalled();
  });

  it('gets a new totals table when the aggregations change', () => {
    model.totalsConfig = { ...TOTALS_CONFIG, operationOrder: [AVG, SUM] };
    expect(model.table.getTotalsTable).toHaveBeenCalledTimes(2);
  });
});

describe('handleCustomColumnsChanged', () => {
  it('removes missing columns from column header groups and re-indexes them', () => {
    const columns = irisGridTestUtils.makeColumns(3, 'name_');
    const model = makeModel(columns);
    model.columnHeaderGroups = IrisGridUtils.parseColumnHeaderGroups(model, [
      { name: 'Group', children: ['name_1', 'name_2'], color: null },
    ]).groups;

    (model.table as { columns: DhType.Column[] }).columns = [
      columns[0],
      columns[2],
    ];
    model.handleCustomColumnsChanged();

    expect(
      model.columnHeaderGroups.map(({ name, children, childIndexes }) => ({
        name,
        children,
        childIndexes,
      }))
    ).toEqual([{ name: 'Group', children: ['name_2'], childIndexes: [1] }]);
  });
});
