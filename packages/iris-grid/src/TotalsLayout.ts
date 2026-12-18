import type { ColumnName, UITotalsTableConfig } from './CommonTypes';
import AggregationOperation from './sidebar/aggregations/AggregationOperation';

/** How aggregations of the entire table are arranged in the floating rows */
export type TotalsLayout =
  | 'rows'
  | 'single'
  | 'labels-above'
  | 'labels-below'
  | 'split'
  | 'inline'
  | 'inline-grouped'
  | 'symbol'
  | 'exceptions'
  | 'grouped'
  | 'caption';

export const DEFAULT_TOTALS_LAYOUT: TotalsLayout = 'rows';

/**
 * How aggregations are named in the floating rows
 * - `full` uses the operation's name, shortening it only when it doesn't fit
 * - `symbol` uses the operation's symbol
 * - `none` hides the names, leaving them to the tooltip
 */
export type TotalsLabelStyle = 'full' | 'symbol' | 'none';

export const DEFAULT_TOTALS_LABEL_STYLE: TotalsLabelStyle = 'full';

export const TOTALS_LAYOUTS: readonly {
  key: TotalsLayout;
  title: string;
}[] = Object.freeze([
  { key: 'rows', title: 'Row per aggregation' },
  { key: 'single', title: 'Single row, no labels' },
  { key: 'labels-above', title: 'Labels above values' },
  { key: 'labels-below', title: 'Labels below values' },
  { key: 'split', title: 'Split cells' },
  { key: 'inline', title: 'Inline labels' },
  { key: 'inline-grouped', title: 'Inline labels, grouped by row' },
  { key: 'symbol', title: 'Inline symbols' },
  { key: 'exceptions', title: 'Row label + exceptions' },
  { key: 'grouped', title: 'Grouped labels' },
  { key: 'caption', title: 'Caption labels' },
]);

/** Only operations with a name too long to sit beside a value need a short label */
const SHORT_LABELS: Partial<Record<AggregationOperation, string>> = {
  [AggregationOperation.ABS_SUM]: '|Sum|',
  [AggregationOperation.MEDIAN]: 'Med',
  [AggregationOperation.COUNT_DISTINCT]: '#Dist',
  [AggregationOperation.DISTINCT]: 'Dist',
  [AggregationOperation.UNIQUE]: 'Uniq',
};

const OPERATION_SYMBOLS: Record<AggregationOperation, string> = {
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
};

export type TotalsRow = {
  /** Whether the row shows the aggregated values, or the names of the operations */
  type: 'value' | 'label';

  /** Text to show in the row footer. Empty if the row has no single operation to name. */
  footer: string;

  /** Operations shown in each column of this row, in display order */
  operations: ReadonlyMap<ColumnName, readonly AggregationOperation[]>;
};

/** One value within a totals cell. Split cells have more than one. */
export type TotalsCellPart = {
  operation: AggregationOperation;
  label: string;

  /** Shorter versions of the label for when it doesn't fit, longest first */
  shortLabels: readonly string[];

  /**
   * Where the label goes
   * - `beside` the value, or in place of it in a label row
   * - `above` the value, in the same row
   * - `group` spans neighbouring columns that have the same label
   */
  labelPosition: 'beside' | 'above' | 'group';

  text: string;
  color: string | null;
};

type TotalsRowsConfig = Pick<
  UITotalsTableConfig,
  'operationMap' | 'operationOrder' | 'layout' | 'labelStyle'
>;

/**
 * Get the name of an operation for a label
 * @param operation The operation to name
 * @param labelStyle How labels are named
 * @returns The name of the operation
 */
export function getOperationLabel(
  operation: AggregationOperation,
  labelStyle: TotalsLabelStyle = DEFAULT_TOTALS_LABEL_STYLE
): string {
  switch (labelStyle) {
    case 'none':
      return '';
    case 'symbol':
      return OPERATION_SYMBOLS[operation];
    default:
      return operation;
  }
}

/**
 * Each row is labelled with the most common of the remaining operations, and
 * takes that operation from every column that has it. No two rows can have the
 * same label, and columns without the labelled operation fill the gaps.
 */
function getLabelledRows(
  columns: readonly (readonly [ColumnName, readonly AggregationOperation[]])[],
  operationOrder: readonly AggregationOperation[]
): TotalsRow[] {
  const remaining = columns.filter(([, operations]) => operations.length > 0);
  if (remaining.length === 0) {
    return [];
  }
  const counts = operationOrder.map(
    operation =>
      remaining.filter(([, operations]) => operations.includes(operation))
        .length
  );
  const footer = operationOrder[counts.indexOf(Math.max(...counts))];
  const getShown = (
    operations: readonly AggregationOperation[]
  ): AggregationOperation =>
    operations.includes(footer) ? footer : operations[0];
  return [
    {
      type: 'value',
      footer,
      operations: new Map(
        remaining.map(([name, operations]) => [name, [getShown(operations)]])
      ),
    },
    ...getLabelledRows(
      remaining.map(([name, operations]) => [
        name,
        operations.filter(operation => operation !== getShown(operations)),
      ]),
      operationOrder
    ),
  ];
}

/** Bounds the search for an arrangement, which is exponential in the worst case */
const MAX_GROUPING_STEPS = 10000;

/**
 * Find a row for each operation so that no row has two operations on the same
 * column. Earlier operations get higher rows where there is a choice.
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
    if (steps > MAX_GROUPING_STEPS) {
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
 * Use as few rows as possible: one per operation on the busiest column. Each
 * operation stays in one row if any arrangement allows it. Otherwise operations
 * take the top row where all their columns are free, and an operation with no
 * such row splits across the free rows of its columns.
 */
function getGroupedStackedRows(
  columns: readonly (readonly [ColumnName, readonly AggregationOperation[]])[],
  operationOrder: readonly AggregationOperation[],
  rowCount: number
): TotalsRow[] {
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
    () => new Map<ColumnName, readonly AggregationOperation[]>()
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
      (sharedRow ?? rows.find(row => !row.has(name)))?.set(name, [operation]);
    });
  });
  return rows.map(rowOperations => ({
    type: 'value',
    footer: '',
    operations: rowOperations,
  }));
}

/**
 * Arrange the configured aggregations into floating rows. Rows that only hold
 * labels are left out when labels are hidden.
 * @param config The totals config to get the rows for
 * @returns The floating rows, from top to bottom
 */
export function getTotalsRows(config: TotalsRowsConfig | null): TotalsRow[] {
  if (config == null) {
    return [];
  }
  const rows = getLayoutRows(config);
  return config.labelStyle === 'none'
    ? rows.filter(({ type }) => type !== 'label')
    : rows;
}

function getLayoutRows(config: TotalsRowsConfig): TotalsRow[] {
  const { operationMap, operationOrder } = config;
  const layout = config.layout ?? DEFAULT_TOTALS_LAYOUT;
  const columns = Object.entries(operationMap).map(
    ([name, operations]) =>
      [
        name,
        operationOrder.filter(operation => operations.includes(operation)),
      ] as const
  );
  const maxOperations = Math.max(
    0,
    ...columns.map(([, operations]) => operations.length)
  );

  const getOperationRows = (): TotalsRow[] =>
    operationOrder.map(operation => ({
      type: 'value',
      footer: operation,
      operations: new Map(
        columns
          .filter(([, operations]) => operations.includes(operation))
          .map(([name]) => [name, [operation]])
      ),
    }));

  // The nth row has the nth operation of every column, so only columns with
  // multiple operations use more than the first row
  const getStackedRows = (): TotalsRow[] =>
    Array.from({ length: maxOperations }, (_, i) => ({
      type: 'value',
      footer: '',
      operations: new Map(
        columns
          .filter(([, operations]) => operations.length > i)
          .map(([name, operations]) => [name, [operations[i]]])
      ),
    }));

  switch (layout) {
    case 'single':
    case 'labels-above':
    case 'labels-below':
    case 'grouped':
    case 'split': {
      if (maxOperations > 1 && layout !== 'split') {
        return getOperationRows();
      }
      const operations = new Map(columns);
      const valueRow: TotalsRow = { type: 'value', footer: '', operations };
      const labelRow: TotalsRow = { type: 'label', footer: '', operations };
      if (layout === 'single') {
        return [valueRow];
      }
      return layout === 'labels-below'
        ? [valueRow, labelRow]
        : [labelRow, valueRow];
    }
    case 'inline':
    case 'symbol':
    case 'caption':
      return getStackedRows();
    case 'inline-grouped':
      return getGroupedStackedRows(columns, operationOrder, maxOperations);
    case 'exceptions':
      return getLabelledRows(columns, operationOrder);
    case 'rows':
    default:
      return getOperationRows();
  }
}

/**
 * Get the label to draw beside a value
 * @param layout The layout of the totals
 * @param row The row the value is in
 * @param operation The operation the value is for
 * @returns The label, or an empty string if the value is labelled elsewhere
 */
export function getInlineLabel(
  layout: TotalsLayout,
  row: TotalsRow,
  operation: AggregationOperation,
  labelStyle: TotalsLabelStyle = DEFAULT_TOTALS_LABEL_STYLE
): string {
  if (labelStyle === 'none') {
    return '';
  }
  switch (layout) {
    case 'inline':
    case 'inline-grouped':
    case 'caption':
      return getOperationLabel(operation, labelStyle);
    case 'symbol':
      return OPERATION_SYMBOLS[operation];
    case 'exceptions':
      return row.footer === operation
        ? ''
        : getOperationLabel(operation, labelStyle);
    default:
      return '';
  }
}

/**
 * Get the shorter versions of an operation's label
 * @param layout The layout of the totals
 * @param operation The operation to get the labels for
 * @param labelStyle How labels are named
 * @returns The labels from longest to shortest, not including the label itself
 */
export function getShortLabels(
  layout: TotalsLayout,
  operation: AggregationOperation,
  labelStyle: TotalsLabelStyle = DEFAULT_TOTALS_LABEL_STYLE
): readonly string[] {
  // A symbol is already as short as a label gets
  if (labelStyle !== 'full') {
    return [];
  }
  switch (layout) {
    case 'inline':
    case 'inline-grouped':
    case 'exceptions':
    case 'grouped':
    case 'caption':
      return [SHORT_LABELS[operation], OPERATION_SYMBOLS[operation]].filter(
        (label): label is string => label != null
      );
    default:
      return [];
  }
}

export function getLabelPosition(
  layout: TotalsLayout,
  labelStyle: TotalsLabelStyle = DEFAULT_TOTALS_LABEL_STYLE
): TotalsCellPart['labelPosition'] {
  if (labelStyle === 'none') {
    return 'beside';
  }
  switch (layout) {
    case 'caption':
      return 'above';
    case 'grouped':
      return 'group';
    default:
      return 'beside';
  }
}
