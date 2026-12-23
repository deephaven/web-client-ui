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

/** Bounds the search for an arrangement, which is exponential in the worst case */
const MAX_ARRANGEMENT_STEPS = 10000;

/**
 * Find a row for each operation so that no row has two operations on the same
 * column. Earlier operations get higher rows where there is a choice.
 * @param operationColumns The columns of each operation, in order
 * @param rowCount The number of rows available
 * @returns The row of each operation, or null if there is no such arrangement
 */
function findOperationRows(
  operationColumns: readonly (readonly ColumnName[])[],
  rowCount: number
): number[] | null {
  const usedColumns = Array.from(
    { length: rowCount },
    () => new Set<ColumnName>()
  );
  const operationRows: number[] = [];
  let steps = 0;
  const place = (index: number): boolean => {
    if (index === operationColumns.length) {
      return true;
    }
    steps += 1;
    if (steps > MAX_ARRANGEMENT_STEPS) {
      return false;
    }
    const names = operationColumns[index];
    return usedColumns.some((used, row) => {
      if (names.some(name => used.has(name))) {
        return false;
      }
      names.forEach(name => used.add(name));
      operationRows[index] = row;
      if (place(index + 1)) {
        return true;
      }
      names.forEach(name => used.delete(name));
      return false;
    });
  };
  return place(0) ? operationRows : null;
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
