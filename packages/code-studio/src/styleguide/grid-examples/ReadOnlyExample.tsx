/* eslint class-methods-use-this: "off" */
import React, { type ReactElement, useState } from 'react';
import memoize from 'memoize-one';
import { type ModelIndex, MockTreeGridModel } from '@deephaven/grid';
import { IrisGrid, type ReadonlyQuickFilterMap } from '@deephaven/iris-grid';
import { useApi } from '@deephaven/jsapi-bootstrap';
import type { dh as DhType } from '@deephaven/jsapi-types';
import { Formatter } from '@deephaven/jsapi-utils';
import MockIrisGridTreeModel from '../MockIrisGridTreeModel';

/**
 * Sortable and filterable, so the controls are only disabled by the read-only props.
 */
class SortableFilterableModel extends MockIrisGridTreeModel {
  private currentFormatter = new Formatter(this.dh);

  get formatter(): Formatter {
    return this.currentFormatter;
  }

  set formatter(formatter: Formatter) {
    this.currentFormatter = formatter;
  }

  // IrisGrid rebuilds quick filters from the columns on mount. A literal stands
  // in for the column value, since the mock has no table to filter.
  get columns(): DhType.Column[] {
    return this.getFilterableColumns(super.columns);
  }

  getFilterableColumns = memoize(
    (columns: DhType.Column[]): DhType.Column[] =>
      columns.map(column => ({
        ...column,
        filter: () => this.dh.FilterValue.ofString(column.name),
      })) as DhType.Column[]
  );

  isColumnSortable(index: ModelIndex): boolean {
    return true;
  }

  isFilterable(columnIndex: ModelIndex): boolean {
    return true;
  }
}

/**
 * An IrisGrid with applied sorts and quick filters that the user can't change.
 */
function ReadOnlyExample(): ReactElement {
  const dh = useApi();
  const [model] = useState(
    () => new SortableFilterableModel(dh, new MockTreeGridModel())
  );
  // The mock columns can't create sorts or filters, so build them directly
  const [sorts] = useState<readonly DhType.Sort[]>(() => [
    {
      column: model.columns[1],
      direction: 'ASC',
      isAbs: false,
    } as unknown as DhType.Sort,
  ]);
  const [quickFilters] = useState<ReadonlyQuickFilterMap>(
    () =>
      new Map([
        [
          0,
          {
            text: 'A',
            filter: dh.FilterCondition.search(dh.FilterValue.ofString('A')),
          },
        ],
      ])
  );
  return (
    <IrisGrid
      model={model}
      density="regular"
      sorts={sorts}
      quickFilters={quickFilters}
      isFilterBarShown
      isSortsReadOnly
      isQuickFiltersReadOnly
    />
  );
}

export default ReadOnlyExample;
