import { useEffect, useState } from 'react';
import { useConnection } from '@deephaven/app-utils';
import {
  type Aggregation,
  type IrisGridModel,
  IrisGridModelFactory,
  TOTALS_LAYOUTS,
  type TotalsLayout,
} from '@deephaven/iris-grid';
import { useApi } from '@deephaven/jsapi-bootstrap';
import type { dh } from '@deephaven/jsapi-types';

export const DEFAULT_TABLE = 'by_sym_aggs';
export const NARROW_TABLE = 'narrow_columns';

export const VARIANTS: Record<TotalsLayout, { source: string; note: string }> =
  {
    rows: {
      source: 'Today',
      note: 'One row per aggregation, named at the right edge.',
    },
    single: {
      source: 'Ticket description',
      note: 'One row. Hover a value to see its aggregation. Returns to a row per aggregation when a column has more than one.',
    },
    'labels-above': {
      source: 'Don, comment option 2',
      note: 'A label row, then a value row. Returns to a row per aggregation when a column has more than one.',
    },
    'labels-below': {
      source: 'Don, comment option 1',
      note: 'A value row, then a label row. Returns to a row per aggregation when a column has more than one.',
    },
    split: {
      source: 'Mike, comment',
      note: 'Columns with more than one aggregation split into equal parts, so it is always two rows.',
    },
    inline: {
      source: 'Added',
      note: 'The label sits beside the value, and shortens when there is no room. A second aggregation on a column stacks below the first.',
    },
    'inline-grouped': {
      source: 'Don, follow-up',
      note: 'Like inline labels, but each aggregation keeps to one row, so rows line up by aggregation. Uses as few rows as possible: one per aggregation on the busiest column. Splits an aggregation across rows only when no arrangement keeps every aggregation whole.',
    },
    symbol: {
      source: 'Added',
      note: 'Inline labels shortened to symbols, for narrow columns and large numbers. Hover for the name.',
    },
    exceptions: {
      source: 'Added',
      note: 'The right edge names the most common aggregation. Only values that differ get a label, which shortens when there is no room.',
    },
    grouped: {
      source: 'Added',
      note: 'Like labels above, but neighbouring columns with the same aggregation share one label. Returns to a row per aggregation when a column has more than one.',
    },
    caption: {
      source: 'Added',
      note: 'One taller row with a small label above each value. A second aggregation on a column stacks below the first.',
    },
  };

// Follow-up variants keep the numbers people have already discussed, e.g. 5b
export const VARIANT_NUMBERS = TOTALS_LAYOUTS.reduce<string[]>(
  (numbers, { key }) => {
    if (key === 'inline-grouped') {
      return [...numbers, `${numbers[numbers.length - 1]}b`];
    }
    const base = numbers.filter(n => !n.endsWith('b')).length;
    return [...numbers, `${base}`];
  },
  []
);

export const agg = (operation: string, ...selected: string[]): Aggregation => ({
  operation: operation as Aggregation['operation'],
  selected,
  invert: false,
});

export const SCENARIOS: Record<
  string,
  { title: string; table?: string; aggregations: readonly Aggregation[] }
> = {
  mixed: {
    title: 'One per column, mixed',
    aggregations: [
      agg('Sum', 'Dollars_Tot', 'Shares_Tot'),
      agg('Avg', 'Trade_Count', 'Avg_Price', 'Last_Price'),
      agg('CountDistinct', 'Sym'),
    ],
  },
  mostlySum: {
    title: 'One per column, mostly Sum',
    aggregations: [
      agg(
        'Sum',
        'Dollars_Tot',
        'Shares_Tot',
        'Trade_Count',
        'Last_Price',
        'Open_Price',
        'WtdAvg_Price',
        'Std_Price',
        'Intra_Perc'
      ),
      agg('Avg', 'Avg_Price'),
      agg('CountDistinct', 'Sym'),
    ],
  },
  oneDouble: {
    title: 'Second aggregation on one column',
    aggregations: [
      agg('Sum', 'Dollars_Tot', 'Shares_Tot'),
      agg('Avg', 'Shares_Tot', 'Trade_Count', 'Avg_Price', 'Last_Price'),
      agg('CountDistinct', 'Sym'),
    ],
  },
  sketch: {
    title: 'Two on one column (Sum ×3, Avg ×4)',
    aggregations: [
      agg('Sum', 'Dollars_Tot', 'Shares_Tot', 'Trade_Count'),
      agg('Avg', 'Dollars_Tot', 'Last_Price', 'Open_Price', 'Avg_Price'),
      agg('Max', 'Intra_Perc'),
    ],
  },
  longest: {
    title: 'CountDistinct on several columns',
    aggregations: [
      agg('Sum', 'Dollars_Tot', 'Shares_Tot', 'Open_Price', 'WtdAvg_Price'),
      agg('CountDistinct', 'Sym', 'Trade_Count', 'Std_Price'),
    ],
  },
  many: {
    title: 'Several on large numbers',
    aggregations: [
      agg('Sum', 'Dollars_Tot', 'Shares_Tot'),
      agg('Min', 'Dollars_Tot', 'Last_Price'),
      agg('Max', 'Dollars_Tot', 'Last_Price'),
      agg('Avg', 'Shares_Tot', 'Avg_Price'),
      agg('CountDistinct', 'Sym', 'Trade_Count'),
    ],
  },
  manyMismatched: {
    title: 'Several, plus three different ones on Open_Price',
    aggregations: [
      agg('Sum', 'Dollars_Tot', 'Shares_Tot'),
      agg('Min', 'Dollars_Tot', 'Last_Price', 'Open_Price'),
      agg('Max', 'Dollars_Tot', 'Last_Price', 'Open_Price'),
      agg('Avg', 'Shares_Tot', 'Avg_Price', 'Open_Price'),
      agg('CountDistinct', 'Sym', 'Trade_Count'),
    ],
  },
  everyColumn: {
    title: 'Worst case: all 14, one per narrow column',
    table: NARROW_TABLE,
    aggregations: [
      agg('Sum', 'Qty'),
      agg('AbsSum', 'Chg'),
      agg('Min', 'Lo'),
      agg('Max', 'Hi'),
      agg('Var', 'Vr'),
      agg('Avg', 'Px'),
      agg('Median', 'Md'),
      agg('Std', 'Sd'),
      agg('First', 'Op'),
      agg('Last', 'Cl'),
      agg('CountDistinct', 'Id'),
      agg('Distinct', 'Sz'),
      agg('Count', 'N'),
      agg('Unique', 'Ex'),
    ],
  },
  everyStacked: {
    title: 'Worst case: all 14 on one column',
    table: NARROW_TABLE,
    aggregations: [
      'Sum',
      'AbsSum',
      'Min',
      'Max',
      'Var',
      'Avg',
      'Median',
      'Std',
      'First',
      'Last',
      'CountDistinct',
      'Distinct',
      'Count',
      'Unique',
    ].map(operation => agg(operation, 'Ex')),
  },
};

/**
 * Load a separate grid model for each entry, so each grid can have its own
 * aggregations. Each distinct table is fetched once and copied.
 */
export function useTableModels(tableNames: readonly string[]): {
  models: readonly IrisGridModel[] | null;
  error: string | null;
} {
  const api = useApi();
  const connection = useConnection();
  const key = tableNames.join(',');
  const [result, setResult] = useState<{
    key: string;
    models: readonly IrisGridModel[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    function loadModels() {
      const names = key.split(',');
      const uniqueNames = [...new Set(names)];
      const definitions = new Map<string, dh.ide.VariableDefinition>();
      let isCanceled = false;
      let isRequested = false;
      let loaded: readonly IrisGridModel[] = [];

      async function load() {
        try {
          const tables = new Map<string, dh.Table>(
            await Promise.all(
              uniqueNames.map(
                async name =>
                  [
                    name,
                    (await connection.getObject(
                      definitions.get(name) as dh.ide.VariableDefinition
                    )) as dh.Table,
                  ] as const
              )
            )
          );
          const copies = await Promise.all(
            names.map(name => (tables.get(name) as dh.Table).copy())
          );
          tables.forEach(table => table.close());
          loaded = await Promise.all(
            copies.map(copy => IrisGridModelFactory.makeModel(api, copy))
          );
          if (isCanceled) {
            loaded.forEach(model => model.close());
            return;
          }
          setResult({ key, models: loaded });
        } catch (e) {
          setError(`${e}`);
        }
      }

      const unsubscribe = connection.subscribeToFieldUpdates(
        ({ created, updated }) => {
          [...created, ...updated].forEach(definition => {
            if (
              definition.title != null &&
              uniqueNames.includes(definition.title)
            ) {
              definitions.set(definition.title, definition);
            }
          });
          if (!isRequested && definitions.size === uniqueNames.length) {
            isRequested = true;
            load();
          }
        }
      );
      return () => {
        isCanceled = true;
        unsubscribe();
        loaded.forEach(model => model.close());
      };
    },
    [api, connection, key]
  );

  return {
    models: result?.key === key ? result.models : null,
    error,
  };
}
