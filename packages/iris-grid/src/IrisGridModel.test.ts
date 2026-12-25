import { waitFor } from '@testing-library/react';
import type {
  InputTable,
  Table,
  TableViewportSubscription,
  TotalsTable,
  TreeTable,
} from '@deephaven/jsapi-types';
import { Formatter } from '@deephaven/jsapi-utils';
import { TestUtils } from '@deephaven/test-utils';
import IrisGridModel from './IrisGridModel';
import IrisGridTestUtils from './IrisGridTestUtils';
import { type UITotalsTableConfig } from './CommonTypes';

jest.useFakeTimers();

const irisGridTestUtils = new IrisGridTestUtils(dh);

describe('viewport and subscription tests', () => {
  let table: Table;
  let subscription: TableViewportSubscription;
  let model: IrisGridModel;

  beforeEach(() => {
    table = irisGridTestUtils.makeTable();
    subscription = irisGridTestUtils.makeSubscription(table);
    table.setViewport = jest.fn(() => subscription);
    table.applyFilter = jest.fn(val => val);
    table.applySort = jest.fn(val => val);
    (table as { customColumns: unknown }).customColumns = [];
    table.applyCustomColumns = jest.fn(val => {
      (table as { customColumns: unknown }).customColumns = [...val];
      return val as string[];
    });
    subscription.setViewport = jest.fn();
    subscription.close = jest.fn();
    model = irisGridTestUtils.makeModel(table);
  });

  it('applies viewport to existing subscription', () => {
    expect(table.setViewport).not.toHaveBeenCalled();

    model.setViewport(0, 100);
    expect(table.setViewport).not.toHaveBeenCalled();
    expect(subscription.setViewport).not.toHaveBeenCalled();

    jest.runAllTimers();
    expect(table.setViewport).toHaveBeenCalledTimes(1);
    expect(subscription.setViewport).not.toHaveBeenCalled();
  });

  it('applies a new viewport only if there is a change', () => {
    expect(table.setViewport).toHaveBeenCalledTimes(0);
    model.setViewport(0, 100);
    jest.runAllTimers();
    expect(table.setViewport).toHaveBeenCalledTimes(1);
    expect(subscription.setViewport).not.toHaveBeenCalled();
    jest.clearAllMocks();

    model.setViewport(0, 100);
    jest.runAllTimers();
    expect(table.setViewport).not.toHaveBeenCalled();
    expect(subscription.setViewport).not.toHaveBeenCalled();

    // The existing subscription gets updated
    model.setViewport(10, 110);
    jest.runAllTimers();
    expect(table.setViewport).not.toHaveBeenCalled();
    expect(subscription.setViewport).toHaveBeenCalledTimes(1);
  });

  it('makes a new subscription if filters/sorts/custom columns have changed, batches requests', () => {
    model.setViewport(0, 100);
    jest.runAllTimers();
    expect(table.setViewport).toHaveBeenCalledTimes(1);
    expect(subscription.setViewport).not.toHaveBeenCalled();
    expect(subscription.close).not.toHaveBeenCalled();
    jest.clearAllMocks();

    model.filter = [irisGridTestUtils.makeFilter()];
    jest.runAllTimers();
    expect(table.setViewport).toHaveBeenCalledTimes(1);
    expect(subscription.setViewport).not.toHaveBeenCalled();
    expect(subscription.close).toHaveBeenCalled();

    jest.clearAllMocks();
    model.startListening();
    model.filter = [irisGridTestUtils.makeFilter()];
    model.sort = [irisGridTestUtils.makeSort()];
    model.customColumns = ['A=i'];
    jest.runAllTimers();
    expect(subscription.close).toHaveBeenCalled();
    expect(subscription.setViewport).not.toHaveBeenCalled();
    expect(table.setViewport).not.toHaveBeenCalled();

    // The subscription waits for the custom columns request to complete
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (table as any).fireEvent(dh.Table.EVENT_REQUEST_SUCCEEDED);
    jest.runAllTimers();
    expect(subscription.setViewport).not.toHaveBeenCalled();
    expect(table.setViewport).toHaveBeenCalledTimes(1);
  });

  it('queues multiple updates made rapidly', () => {
    model.setViewport(100, 150);
    model.setViewport(125, 175);
    jest.advanceTimersByTime(500);

    expect(table.setViewport).toHaveBeenCalledTimes(1);
    expect(subscription.setViewport).toHaveBeenCalledTimes(1);
    expect(subscription.close).not.toHaveBeenCalled();
    jest.advanceTimersByTime(5);

    model.setViewport(150, 200);
    model.setViewport(175, 225);

    jest.advanceTimersByTime(500);
    expect(table.setViewport).toHaveBeenCalledTimes(1);
    expect(subscription.setViewport).toHaveBeenCalledTimes(3);
  });

  it('runs all updates if spaced apart', () => {
    model.setViewport(100, 150);
    jest.advanceTimersByTime(500);

    model.setViewport(125, 175);
    jest.advanceTimersByTime(500);

    model.setViewport(150, 200);
    jest.advanceTimersByTime(500);

    expect(table.setViewport).toHaveBeenCalledTimes(1);
    expect(subscription.setViewport).toHaveBeenCalledTimes(2);
    jest.clearAllMocks();
    jest.runAllTimers(); // Check no pending timers
    expect(table.setViewport).toHaveBeenCalledTimes(0);
    expect(subscription.setViewport).toHaveBeenCalledTimes(0);
  });
});

it('updates the model correctly when adding and removing a rollup config', async () => {
  const table = irisGridTestUtils.makeTable();
  const rollupTable = irisGridTestUtils.makeTable();
  const rollupConfig = irisGridTestUtils.makeRollupTableConfig();

  const mock = jest.fn(() =>
    Promise.resolve(rollupTable as unknown as TreeTable)
  );

  table.rollup = mock;
  const model = irisGridTestUtils.makeModel(table);

  expect(mock).not.toHaveBeenCalled();

  model.rollupConfig = rollupConfig;

  expect(mock).toHaveBeenCalledWith(rollupConfig);

  mock.mockClear();

  model.rollupConfig = null;

  expect(table.rollup).not.toHaveBeenCalled();
});

it('isRollupAvailable checks if the rollup method is defined', async () => {
  const table = irisGridTestUtils.makeTable();

  const mock = jest.fn();
  table.rollup = mock;
  const model = irisGridTestUtils.makeModel(table);

  expect(model.isRollupAvailable).toBe(true);
});

it('isAggregatedColumnsAvailable is not available on regular tables', async () => {
  const table = irisGridTestUtils.makeTable();

  const model = irisGridTestUtils.makeModel(table);

  expect(model.isAggregatedColumnsAvailable).toBe(false);
  expect(model.aggregatedColumns.length).toBe(0);
});

it('closes the table correctly when the model is closed', () => {
  const table = irisGridTestUtils.makeTable();
  table.close = jest.fn();
  const model = irisGridTestUtils.makeModel(table);

  model.close();

  expect(table.close).toHaveBeenCalled();
});

describe('totals table tests', () => {
  const TOTALS_CONFIG: UITotalsTableConfig = {
    operationMap: { 1: ['Max', 'Min'] },
    operationOrder: [],
    showOnTop: true,
  };

  let table: Table;
  let totalsTable: TotalsTable;
  let model: IrisGridModel;

  beforeEach(() => {
    table = irisGridTestUtils.makeTable();
    totalsTable = irisGridTestUtils.makeTable();

    table.close = jest.fn();
    table.getTotalsTable = jest.fn(() => Promise.resolve(totalsTable));
    totalsTable.close = jest.fn();

    model = irisGridTestUtils.makeModel(table);
  });

  it('opens a totals table correctly and closes it when done', async () => {
    model.totalsConfig = TOTALS_CONFIG;
    expect(table.getTotalsTable).toHaveBeenCalledWith(TOTALS_CONFIG);

    model.close();

    await waitFor(() => expect(table.close).toHaveBeenCalled());
    expect(totalsTable.close).toHaveBeenCalled();
  });

  it('returns the totals config it was given', () => {
    model.totalsConfig = TOTALS_CONFIG;
    expect(model.totalsConfig).toBe(TOTALS_CONFIG);
  });

  it('keeps the totals table when only the compact layout or labels change', async () => {
    model.totalsConfig = TOTALS_CONFIG;
    // Let the totals table finish loading
    await TestUtils.flushPromises();

    const compactConfig: UITotalsTableConfig = {
      ...TOTALS_CONFIG,
      compactLayout: true,
      labelStyle: 'symbol',
    };
    model.totalsConfig = compactConfig;

    expect(model.totalsConfig).toBe(compactConfig);
    expect(table.getTotalsTable).toHaveBeenCalledTimes(1);
    expect(totalsTable.close).not.toHaveBeenCalled();
  });

  it('closes the totals table correctly after nulling the config', async () => {
    model.totalsConfig = TOTALS_CONFIG;

    model.totalsConfig = null;

    await waitFor(() => expect(table.close).not.toHaveBeenCalled());
    expect(totalsTable.close).toHaveBeenCalled();
  });

  it('handles totals table loading error', async () => {
    const listener = jest.fn();
    model.addEventListener(IrisGridModel.EVENT.REQUEST_FAILED, listener);
    table.getTotalsTable = jest.fn(() =>
      Promise.reject(new Error('TEST ERROR'))
    );

    model.totalsConfig = TOTALS_CONFIG;

    await waitFor(() => expect(listener).toHaveBeenCalled());
  });
});

describe('pending new rows tests', () => {
  const TABLE_SIZE = 100;
  const PENDING_ROW_COUNT = 50;
  let table: Table;
  let inputTable: InputTable;
  let model: IrisGridModel;

  beforeEach(() => {
    table = irisGridTestUtils.makeTable({
      columns: irisGridTestUtils.makeColumns(),
      size: TABLE_SIZE,
    });
    table.close = jest.fn();

    inputTable = IrisGridTestUtils.makeInputTable(
      table.columns.slice(0, 3),
      table.columns.slice(3, 5)
    );

    model = irisGridTestUtils.makeModel(table, new Formatter(dh), inputTable);
    model.pendingRowCount = PENDING_ROW_COUNT;
  });

  it('has the correct number of total rows', () => {
    expect(model.rowCount).toBe(TABLE_SIZE + PENDING_ROW_COUNT);
    model.pendingRowCount = 250;
    expect(model.rowCount).toBe(TABLE_SIZE + 250);
  });

  describe('setting values', () => {
    const x = 3;
    const pendingY = 4;
    const y = TABLE_SIZE + pendingY;
    const value = 'Testing';

    beforeEach(() => {
      model.setValueForCell(x, y, value);
    });

    it('updates the pending data map when setting pending ranges', () => {
      expect(model.pendingDataMap.get(pendingY).data.get(x)).toEqual({ value });
    });

    it('writes pending data to the input table', async () => {
      inputTable.addRows = jest.fn();
      await model.commitPending();
      expect(inputTable.addRows).toHaveBeenCalledWith(
        expect.arrayContaining([expect.objectContaining({ 3: value })])
      );
      expect(model.pendingDataMap.size).toBe(0);
    });
  });

  it('validates pendingDataMap when being set', () => {
    expect(() => {
      model.pendingDataMap = new Map();
    }).not.toThrow();
    expect(() => {
      model.pendingDataMap = new Map([[4, { data: new Map([[5, 'value']]) }]]);
    }).not.toThrow();
    expect(() => {
      model.pendingDataMap = new Map([['invalid', 'data']]);
    }).toThrow();
  });
});
