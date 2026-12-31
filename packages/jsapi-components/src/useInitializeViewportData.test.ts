import { useLayoutEffect } from 'react';
import { act, renderHook } from '@testing-library/react';
import type { dh } from '@deephaven/jsapi-types';
import { generateEmptyKeyedItems } from '@deephaven/jsapi-utils';
import { type WindowedListData } from '@deephaven/react-hooks';
import { ITEM_KEY_PREFIX, type KeyedItem } from '@deephaven/utils';
import { TestUtils } from '@deephaven/test-utils';
import useInitializeViewportData from './useInitializeViewportData';
import useTableSize from './useTableSize';

jest.mock('./useTableSize');

function expectedInitialItems(size: number) {
  return [...generateEmptyKeyedItems(0, size - 1)];
}

const tableSize4 = TestUtils.createMockProxy<dh.Table>({ size: 4 });
const expectedInitial4: KeyedItem<unknown>[] = expectedInitialItems(
  tableSize4.size
);

const tableSize2 = TestUtils.createMockProxy<dh.Table>({ size: 2 });
const expectedInitial2 = expectedInitialItems(tableSize2.size);

/**
 * Update a given number of items in the given windowed data
 * @param data Windowed data to update
 * @param size Number of items to update
 * @returns Updated items array
 */
function updateItems(
  data: WindowedListData<{
    key: string;
    item?: unknown;
  }>,
  size: number
): { key: string; item: string }[] {
  const items: { key: string; item: string }[] = [];

  for (let i = 0; i < size; i += 1) {
    items.push({ key: `${ITEM_KEY_PREFIX}_${i}`, item: `mock.item.${i}` });
  }

  act(() => {
    items.forEach(updatedItem => {
      data.update(updatedItem.key, updatedItem);
    });
  });

  return items;
}

beforeEach(() => {
  TestUtils.asMock(useTableSize).mockImplementation(table => table?.size ?? 0);
});

describe.each([undefined, true, false])(
  'reuseItemsOnTableResize: %s',
  reuseItemsOnTableResize => {
    it.each([null])('should safely handle no table: %s', noTable => {
      const { result } = renderHook(() =>
        useInitializeViewportData(noTable, reuseItemsOnTableResize)
      );
      expect(result.current.items).toEqual([]);
    });

    it('should initialize a ListData object based on Table size', () => {
      const { result } = renderHook(() =>
        useInitializeViewportData(tableSize4, reuseItemsOnTableResize)
      );

      expect(result.current.items).toEqual(expectedInitial4);
    });

    it('should re-initialize a ListData object if Table reference changes', () => {
      const { result, rerender } = renderHook(
        ({ table }) =>
          useInitializeViewportData(table, reuseItemsOnTableResize),
        {
          initialProps: { table: tableSize4 },
        }
      );

      const updatedItems4 = updateItems(result.current, tableSize4.size);

      expect(result.current.items).toEqual(updatedItems4);

      // Re-render with a smaller table instance
      rerender({ table: tableSize2 });

      expect(result.current.items).toEqual(
        reuseItemsOnTableResize === true
          ? updatedItems4.slice(0, tableSize2.size)
          : expectedInitial2
      );

      // Re-render with a larger table instance
      rerender({ table: tableSize4 });

      expect(result.current.items).toEqual(
        reuseItemsOnTableResize === true
          ? [
              ...updatedItems4.slice(0, tableSize2.size),
              ...expectedInitial4.slice(tableSize2.size),
            ]
          : expectedInitial4
      );
    });

    it.each([3, 5])(
      'should re-initialize a ListData object if Table size changes: %s',
      newSize => {
        const { result, rerender } = renderHook(
          ({ table }) =>
            useInitializeViewportData(table, reuseItemsOnTableResize),
          {
            initialProps: { table: tableSize4 },
          }
        );

        expect(result.current.items).toEqual(expectedInitial4);

        const updatedItems4 = updateItems(result.current, tableSize4.size);

        expect(result.current.items).toEqual(updatedItems4);

        // Re-render with new size
        TestUtils.asMock(useTableSize).mockImplementation(() => newSize);
        rerender({
          table:
            tableSize4 /* this table is not actually used due to mocking `useTableSize` above */,
        });

        expect(result.current.items).toEqual(
          reuseItemsOnTableResize === true
            ? [
                ...updatedItems4.slice(0, newSize),
                ...expectedInitialItems(newSize).slice(4),
              ]
            : expectedInitialItems(newSize)
        );
      }
    );
  }
);

it('should keep an update made after render but before the resize effect runs', () => {
  const tableSize5 = TestUtils.createMockProxy<dh.Table>({ size: 5 });
  const updated = { key: `${ITEM_KEY_PREFIX}_0`, item: 'mock.item.0' };

  // A layout effect runs after commit but before passive effects, standing in
  // for a table update that arrives before the resize effect runs.
  const { result, rerender } = renderHook(
    ({ table }) => {
      const viewportData = useInitializeViewportData(table, true);
      useLayoutEffect(() => {
        if (table === tableSize5) {
          viewportData.update(updated.key, updated);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [table]);
      return viewportData;
    },
    { initialProps: { table: tableSize4 } }
  );

  rerender({ table: tableSize5 });

  expect(result.current.items).toEqual([
    updated,
    ...expectedInitialItems(tableSize5.size).slice(1),
  ]);
});
