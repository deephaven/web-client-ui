import type { ColumnName } from './CommonTypes';
import AggregationOperation from './sidebar/aggregations/AggregationOperation';

/**
 * How aggregations are labelled in compact totals rows
 * - `full` uses the operation's name, falling back to its symbol when it doesn't fit
 * - `symbol` uses the operation's symbol
 * - `none` hides the labels, leaving them to the tooltip
 */
export type TotalsLabelStyle = 'full' | 'symbol' | 'none';

export const DEFAULT_TOTALS_LABEL_STYLE: TotalsLabelStyle = 'full';

export const OPERATION_SYMBOLS: Readonly<Record<AggregationOperation, string>> =
  Object.freeze({
    [AggregationOperation.COUNT]: '#',
    [AggregationOperation.MIN]: '↓',
    [AggregationOperation.MAX]: '↑',
    [AggregationOperation.SUM]: 'Σ',
    [AggregationOperation.ABS_SUM]: '|Σ|',
    [AggregationOperation.VAR]: 'σ²',
    [AggregationOperation.AVG]: 'μ',
    [AggregationOperation.MEDIAN]: 'M',
    [AggregationOperation.STD]: 'σ',
    [AggregationOperation.FIRST]: '⇤',
    [AggregationOperation.LAST]: '⇥',
    [AggregationOperation.SKIP]: '',
    [AggregationOperation.COUNT_DISTINCT]: '#≠',
    [AggregationOperation.DISTINCT]: '≠',
    [AggregationOperation.UNIQUE]: '=',
  });

/** The operation shown in each column of a compact totals row */
export type CompactTotalsRow = ReadonlyMap<ColumnName, AggregationOperation>;

/**
 * Safety bound on the search for one group of operations that share columns.
 * Pruning keeps realistic searches far below it; it only stops pathological
 * inputs from hanging the UI, at the cost of splitting an operation.
 */
const MAX_ARRANGEMENT_STEPS = 100000;

/**
 * Find a row for each operation of a group, in order, so that no row has two
 * operations on the same column. Earlier operations get higher rows where
 * there is a choice.
 * @param operationColumns The columns of each operation, in order
 * @param rowCount The number of rows available
 * @returns The row of each operation, or null if there is no such arrangement
 */
function findGroupRows(
  operationColumns: readonly (readonly ColumnName[])[],
  rowCount: number
): number[] | null {
  const usedColumns = Array.from(
    { length: rowCount },
    () => new Set<ColumnName>()
  );
  const operationRows: number[] = [];
  const getRowKey = (used: ReadonlySet<ColumnName>): string =>
    JSON.stringify([...used].sort());
  // Rows are interchangeable for whether the rest can be placed, so a failure
  // only depends on which column sets the rows hold, not their order
  const failedStates = new Set<string>();
  let steps = 0;
  const place = (index: number): boolean => {
    if (index === operationColumns.length) {
      return true;
    }
    const stateKey = `${index}:${usedColumns.map(getRowKey).sort().join()}`;
    if (failedStates.has(stateKey)) {
      return false;
    }
    steps += 1;
    if (steps > MAX_ARRANGEMENT_STEPS) {
      return false;
    }
    const names = operationColumns[index];
    // Placing in a row with the same columns as one already tried has the
    // same outcome
    const triedRows = new Set<string>();
    const isPlaced = usedColumns.some((used, row) => {
      if (names.some(name => used.has(name))) {
        return false;
      }
      const rowKey = getRowKey(used);
      if (triedRows.has(rowKey)) {
        return false;
      }
      triedRows.add(rowKey);
      names.forEach(name => used.add(name));
      operationRows[index] = row;
      if (place(index + 1)) {
        return true;
      }
      names.forEach(name => used.delete(name));
      return false;
    });
    if (!isPlaced) {
      failedStates.add(stateKey);
    }
    return isPlaced;
  };
  return place(0) ? operationRows : null;
}

/**
 * Find a row for each operation so that no row has two operations on the same
 * column. Earlier operations get higher rows where there is a choice.
 *
 * Operations that don't share columns, even through other operations, don't
 * constrain each other, so each such group is arranged separately.
 * @param operationColumns The columns of each operation, in order
 * @param rowCount The number of rows available
 * @returns The row of each operation, or null if there is no such arrangement
 */
function findOperationRows(
  operationColumns: readonly (readonly ColumnName[])[],
  rowCount: number
): number[] | null {
  const groupOf = operationColumns.map((_, index) => index);
  const findGroup = (index: number): number => {
    let group = index;
    while (groupOf[group] !== group) {
      group = groupOf[group];
    }
    return group;
  };
  const columnOperation = new Map<ColumnName, number>();
  operationColumns.forEach((names, index) => {
    names.forEach(name => {
      const other = columnOperation.get(name);
      if (other == null) {
        columnOperation.set(name, index);
      } else {
        groupOf[findGroup(index)] = findGroup(other);
      }
    });
  });

  const groups = new Map<number, number[]>();
  operationColumns.forEach((_, index) => {
    const group = findGroup(index);
    groups.set(group, [...(groups.get(group) ?? []), index]);
  });

  const operationRows: number[] = [];
  return [...groups.values()].every(indices => {
    const rows = findGroupRows(
      indices.map(index => operationColumns[index]),
      rowCount
    );
    rows?.forEach((row, i) => {
      operationRows[indices[i]] = row;
    });
    return rows != null;
  })
    ? operationRows
    : null;
}

/**
 * Arrange aggregations into as few rows as possible: one for each operation on
 * the busiest column.
 *
 * Each operation stays in one row if any arrangement allows it, with earlier
 * operations in higher rows where there is a choice. Otherwise each operation
 * takes the highest row where all its columns are free, and an operation with
 * no such row is split across the free rows of its columns.
 * @param operationMap The operations of each column
 * @param operationOrder The order the operations were added in
 * @returns The rows, from top to bottom
 */
export function getCompactTotalsRows(
  operationMap: Readonly<Record<ColumnName, readonly string[]>>,
  operationOrder: readonly AggregationOperation[]
): CompactTotalsRow[] {
  const columns = Object.entries(operationMap);
  const rowCount = Math.max(
    0,
    ...columns.map(([, operations]) => operations.length)
  );
  const operations = operationOrder
    .map(
      operation =>
        [
          operation,
          columns
            .filter(([, columnOperations]) =>
              columnOperations.includes(operation)
            )
            .map(([name]) => name),
        ] as const
    )
    .filter(([, names]) => names.length > 0);

  const rows = Array.from(
    { length: rowCount },
    () => new Map<ColumnName, AggregationOperation>()
  );
  const operationRows = findOperationRows(
    operations.map(([, names]) => names),
    rowCount
  );
  operations.forEach(([operation, names], index) => {
    const sharedRow =
      operationRows != null
        ? rows[operationRows[index]]
        : rows.find(row => names.every(name => !row.has(name)));
    names.forEach(name => {
      // A column never has more operations than there are rows, so it always
      // has a free row
      (sharedRow ?? rows.find(row => !row.has(name)))?.set(name, operation);
    });
  });
  return rows;
}

/**
 * Get the labels that can name an operation, from longest to shortest.
 * The renderer uses the first that fits, or the last if none do.
 * @param operation The operation to label
 * @param labelStyle How the operation is labelled
 * @returns The labels, or an empty array if labels are hidden
 */
export function getTotalsLabels(
  operation: AggregationOperation,
  labelStyle: TotalsLabelStyle = DEFAULT_TOTALS_LABEL_STYLE
): readonly string[] {
  const symbol = OPERATION_SYMBOLS[operation] || operation;
  switch (labelStyle) {
    case 'none':
      return [];
    case 'symbol':
      return [symbol];
    case 'full':
    default:
      return symbol === operation ? [operation] : [operation, symbol];
  }
}
