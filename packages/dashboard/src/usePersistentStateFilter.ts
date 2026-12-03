import { useContext, useEffect } from 'react';
import {
  PersistentStateContext,
  type PersistentStateFilter,
} from './PersistentStateContext';

/**
 * Adds a filter to the closest PersistentStateProvider, leaving the entries it matches out of the written state.
 * Adding or replacing the filter writes the state if the filter changes it.
 * @param filter The filter. Memoize it, since a new filter re-checks the written state.
 */
export function usePersistentStateFilter(filter: PersistentStateFilter): void {
  const context = useContext(PersistentStateContext);

  useEffect(() => context?.addFilter(filter), [context, filter]);
}

export default usePersistentStateFilter;
