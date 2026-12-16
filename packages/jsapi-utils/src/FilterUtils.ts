import type { dh } from '@deephaven/jsapi-types';
import type { SelectionT } from '@deephaven/utils';
import type TableUtils from './TableUtils';

export interface FilterConditionFactory {
  (
    table: dh.Table | dh.TreeTable | null | undefined
  ): dh.FilterCondition | null;
}

/**
 * Create args for a filter derived from a combobox selection.
 * @param value
 */
export function createComboboxFilterArgs(
  value: string,
  allValue: string
): {
  operator: 'eq' | 'notEq';
  value: string;
} {
  return value === allValue
    ? { operator: 'notEq', value: '' } // this is synonymous with "no filter"
    : { operator: 'eq', value };
}

/**
 * Create a filter condition factory for a `contains` filter that matches the
 * given search text.
 * @param tableUtils TableUtils instance to create filter from
 * @param columnNames Names of the columns to filter
 * @param searchText Text to search (will be trimmed of leading / trailing whitespace)
 * @param timeZone Timezone to use for date parsing
 */
export function createSearchTextFilter(
  tableUtils: TableUtils,
  columnNames: string | string[],
  searchText: string,
  timeZone: string
): FilterConditionFactory {
  /**
   * Creates a filter condition that matches based on search text.
   * @param maybeTable Table to filter
   */
  return function searchTextFilter(
    maybeTable: dh.Table | dh.TreeTable | null | undefined
  ): dh.FilterCondition | null {
    const searchTextTrimmed = searchText.trim();

    if (searchTextTrimmed === '') {
      return null;
    }

    const factory = createFilterConditionFactory(
      columnNames,
      col => tableUtils.makeSearchTextFilter(col, searchTextTrimmed, timeZone),
      'or'
    );

    return factory(maybeTable);
  };
}

/**
 * Create a filter condition factory function.
 * @param columnNames Column names that filter conditions will target
 * @param createColumnCondition Function that can create a `FilterCondition` from
 * a given column. This will be run across all columns corresponding to the given
 * list of column names.
 * @param conditionOperator Operator that will be used to combine multiple
 * `FilterConditions` if multiple column names are given.
 */
export function createFilterConditionFactory(
  columnNames: string | string[],
  createColumnCondition: (column: dh.Column) => dh.FilterCondition,
  conditionOperator: 'and' | 'or' = 'or'
): FilterConditionFactory {
  return function filterConditionFactory(
    maybeTable: dh.Table | dh.TreeTable | null | undefined
  ): dh.FilterCondition | null {
    const maybeColumns = maybeTable?.findColumns(
      typeof columnNames === 'string' ? [columnNames] : columnNames
    );

    if (maybeColumns == null || maybeColumns.length === 0) {
      return null;
    }

    const filterConditions = maybeColumns.map(createColumnCondition);

    return filterConditions.reduce((current, next) =>
      current[conditionOperator](next)
    );
  };
}

/**
 * Create a filter condition factory for a filter operator that matches the
 * given value.
 * @param tableUtils TableUtils instance to create filter from
 * @param columnNames Column names to compare value to
 * @param value Value to match
 * @param operator Operator to use for matching
 */
export function createValueFilter(
  tableUtils: TableUtils,
  columnNames: string | string[],
  value: string,
  operator:
    | 'contains'
    | 'containsIgnoreCase'
    | 'eq'
    | 'eqIgnoreCase'
    | 'notEq'
    | 'notEqIgnoreCase'
): FilterConditionFactory {
  /**
   * Creates a filter condition that matches based on matching a given value.
   * @param maybeTable Table to filter
   */
  return createFilterConditionFactory(
    columnNames,
    col => col.filter()[operator](tableUtils.makeFilterValue(col.type, value)),
    'or'
  );
}

/**
 * Create a filter condition factory for a filter that matches a given Selection.
 * If column is not found or selection parameter is 'all', the factory will return
 * null to indicate the results will be unfiltered.
 * @param tableUtils TableUtils instance to create filter from
 * @param columnName The column name to filter
 * @param selection 'all' or an array of values to filter by
 * @param emptySelectionEqAll If true, empty selection means select
 * all. If false, it means select none.
 * @param invertSelection  Invert the selection (eg. All items are selected,
 * then you deselect items)
 */
export function createSelectedValuesFilter<TValue>(
  tableUtils: TableUtils,
  columnName: string,
  selection: SelectionT<TValue>,
  emptySelectionEqAll: boolean,
  invertSelection: boolean
): FilterConditionFactory {
  /**
   * Creates a filter condition that matches rows for selected values. Returns
   * null to indicate no filtering.
   * @param maybeTable the table to filter
   */
  return function selectedValuesFilter(
    maybeTable: dh.Table | dh.TreeTable | null | undefined
  ): dh.FilterCondition | null {
    const maybeColumn = maybeTable?.findColumn(columnName);

    const isAllSelected =
      selection === 'all' || (emptySelectionEqAll && selection.size === 0);

    if (maybeColumn == null || isAllSelected) {
      return null;
    }

    return tableUtils.makeSelectValueFilter(
      maybeColumn,
      [...selection.keys()],
      invertSelection
    );
  };
}

/**
 * Creates a `notNullOrEmptyFilterCondition` function.
 * @param tableUtils TableUtils instance to use for making filters.
 */
export function createNotNullOrEmptyFilterCondition(tableUtils: TableUtils) {
  /**
   * Returns a filter condition that matches values in a given column that are
   * not null or empty string.
   */
  return function notNullOrEmptyFilterCondition(
    column: dh.Column
  ): dh.FilterCondition {
    return column
      .filter()
      .isNull()
      .not()
      .and(column.filter().notEq(tableUtils.makeFilterValue(column.type, '')));
  };
}

/**
 * Creates a `showOnlyEmptyFilterCondition` function that can be toggled on or
 * off.
 * @param tableUtils TableUtils instance to use for making filters.
 * @param isOn Flag to indicate if the filter should be on or off.
 */
export function createShowOnlyEmptyFilterCondition(
  tableUtils: TableUtils,
  isOn: boolean
) {
  /**
   * Returns a filter condition that matches values in a given column. If the
   * `isOn` param is true, this will filter to only null or empty string values.
   * If `isOn` is false, it will return a filter that matches all values.
   */
  return function showOnlyEmptyFilterCondition(
    column: dh.Column
  ): dh.FilterCondition {
    const filter = column.filter();
    const emptyStringValue = tableUtils.makeFilterValue(column.type, '');
    const eqEmptyStringCondition = filter.eq(emptyStringValue);

    if (isOn) {
      return filter.isNull().or(eqEmptyStringCondition);
    }

    // If filter is off, return a condition that will always be true
    return eqEmptyStringCondition.or(filter.notEq(emptyStringValue));
  };
}

/**
 * Text filters built from the server's built-in pattern filters rather than
 * `invoke` formulas, which the server compiles for every new value. The
 * positive filters exclude null values and the negative filters keep them.
 */

/**
 * Quotes text as a Java regex literal, like Java's `Pattern.quote`, including
 * any `\E` in the text, which would otherwise end the quoting early.
 * @param text Text to match literally
 * @returns Regex that matches the text
 */
export function quoteRegex(text: string): string {
  return `\\Q${text.replaceAll('\\E', '\\E\\\\E\\Q')}\\E`;
}

function createMatchesCondition(
  dhApi: typeof dh,
  column: dh.Column,
  pattern: string,
  ignoreCase: boolean
): dh.FilterCondition {
  const value = dhApi.FilterValue.ofString(pattern);
  return ignoreCase
    ? column.filter().matchesIgnoreCase(value)
    : column.filter().matches(value);
}

function containsPattern(text: string): string {
  return `(?s).*${quoteRegex(text)}.*`;
}

function startsWithPattern(text: string): string {
  return `(?s)${quoteRegex(text)}.*`;
}

function endsWithPattern(text: string): string {
  return `(?s).*${quoteRegex(text)}`;
}

/**
 * Creates a filter condition for non-null values that contain the text.
 * @param dhApi JS API
 * @param column Column to filter
 * @param text Text to find; empty text matches every non-null value
 * @param ignoreCase Whether to ignore case
 */
export function createContainsFilterCondition(
  dhApi: typeof dh,
  column: dh.Column,
  text: string,
  ignoreCase: boolean
): dh.FilterCondition {
  const notNull = column.filter().isNull().not();
  // Legacy workers reject an empty contains filter
  if (text === '') {
    return notNull;
  }
  const value = dhApi.FilterValue.ofString(text);
  return notNull.and(
    ignoreCase
      ? column.filter().containsIgnoreCase(value)
      : column.filter().contains(value)
  );
}

/**
 * Creates a filter condition for null values and values that don't contain
 * the text.
 *
 * Uses a negated regex match rather than a negated contains: legacy workers
 * run a negated contains as a pattern that doesn't match across newlines, so
 * it would keep multi-line values that contain the text.
 * @param dhApi JS API
 * @param column Column to filter
 * @param text Text to find; empty text matches only null values
 * @param ignoreCase Whether to ignore case
 */
export function createNotContainsFilterCondition(
  dhApi: typeof dh,
  column: dh.Column,
  text: string,
  ignoreCase: boolean
): dh.FilterCondition {
  const isNull = column.filter().isNull();
  if (text === '') {
    return isNull;
  }
  return isNull.or(
    createMatchesCondition(
      dhApi,
      column,
      containsPattern(text),
      ignoreCase
    ).not()
  );
}

/**
 * Creates a filter condition for non-null values that start with the text.
 * @param dhApi JS API
 * @param column Column to filter
 * @param text Text the value must start with
 * @param ignoreCase Whether to ignore case
 */
export function createStartsWithFilterCondition(
  dhApi: typeof dh,
  column: dh.Column,
  text: string,
  ignoreCase: boolean
): dh.FilterCondition {
  return column
    .filter()
    .isNull()
    .not()
    .and(
      createMatchesCondition(dhApi, column, startsWithPattern(text), ignoreCase)
    );
}

/**
 * Creates a filter condition for null values and values that don't start with
 * the text.
 * @param dhApi JS API
 * @param column Column to filter
 * @param text Text the value must not start with
 * @param ignoreCase Whether to ignore case
 */
export function createNotStartsWithFilterCondition(
  dhApi: typeof dh,
  column: dh.Column,
  text: string,
  ignoreCase: boolean
): dh.FilterCondition {
  return column
    .filter()
    .isNull()
    .or(
      createMatchesCondition(
        dhApi,
        column,
        startsWithPattern(text),
        ignoreCase
      ).not()
    );
}

/**
 * Creates a filter condition for non-null values that end with the text.
 * @param dhApi JS API
 * @param column Column to filter
 * @param text Text the value must end with
 * @param ignoreCase Whether to ignore case
 */
export function createEndsWithFilterCondition(
  dhApi: typeof dh,
  column: dh.Column,
  text: string,
  ignoreCase: boolean
): dh.FilterCondition {
  return column
    .filter()
    .isNull()
    .not()
    .and(
      createMatchesCondition(dhApi, column, endsWithPattern(text), ignoreCase)
    );
}

/**
 * Creates a filter condition for null values and values that don't end with
 * the text.
 * @param dhApi JS API
 * @param column Column to filter
 * @param text Text the value must not end with
 * @param ignoreCase Whether to ignore case
 */
export function createNotEndsWithFilterCondition(
  dhApi: typeof dh,
  column: dh.Column,
  text: string,
  ignoreCase: boolean
): dh.FilterCondition {
  return column
    .filter()
    .isNull()
    .or(
      createMatchesCondition(
        dhApi,
        column,
        endsWithPattern(text),
        ignoreCase
      ).not()
    );
}
