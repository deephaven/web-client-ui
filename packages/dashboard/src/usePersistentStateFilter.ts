import { useContext, useEffect } from 'react';
import {
  PersistentStateContext,
  type PersistentStateFilter,
} from './PersistentStateContext';

/**
 * Adds a filter to the closest PersistentStateProvider, leaving the entries it matches out of the written state.
 * Adding or replacing the filter writes the state.
 * @param filter The filter, or undefined to add none, e.g. while the content it depends on is loading.
 *               Memoize it, since a new filter writes the state.
 */
export function usePersistentStateFilter(
  filter: PersistentStateFilter | undefined
): void {
  const context = useContext(PersistentStateContext);

  useEffect(
    () => (filter == null ? undefined : context?.addFilter(filter)),
    [context, filter]
  );
}

export default usePersistentStateFilter;
