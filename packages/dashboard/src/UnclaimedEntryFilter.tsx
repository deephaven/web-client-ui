import useUnclaimedEntryFilter from './useUnclaimedEntryFilter';

/**
 * Component version of `useUnclaimedEntryFilter`, for a component that renders the PersistentStateProvider itself.
 * Render it inside the provider.
 * @param props.ready Whether the content below the provider has rendered
 * @returns null
 */
export function UnclaimedEntryFilter({ ready }: { ready: boolean }): null {
  useUnclaimedEntryFilter(ready);
  return null;
}

export default UnclaimedEntryFilter;
