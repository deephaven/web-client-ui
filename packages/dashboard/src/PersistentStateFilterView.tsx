import { type PersistentStateFilter } from './PersistentStateContext';
import usePersistentStateFilter from './usePersistentStateFilter';

/**
 * Component version of `usePersistentStateFilter`, for a component that renders the
 * PersistentStateProvider itself, so it can't call the hook for that provider.
 * Render it inside the provider.
 * @param props.filter The filter, or undefined to add none. Memoize it, since a new filter writes the state.
 * @returns null
 */
export function PersistentStateFilterView({
  filter,
}: {
  filter: PersistentStateFilter | undefined;
}): null {
  usePersistentStateFilter(filter);
  return null;
}

export default PersistentStateFilterView;
