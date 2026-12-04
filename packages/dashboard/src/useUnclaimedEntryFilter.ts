import { type PersistentStateFilter } from './PersistentStateContext';
import usePersistentStateFilter from './usePersistentStateFilter';

const removeUnclaimed: PersistentStateFilter = (key, value, isClaimed) =>
  !isClaimed;

/**
 * Removes entries no component has claimed from what the closest PersistentStateProvider writes,
 * e.g. after a component is renamed or its key changes. They're retained in memory, so a component
 * that renders later in the session still gets its state, and is written again once it does.
 * Use `UnclaimedEntryFilter` instead in a component that renders the provider itself.
 * @param ready Whether the content below the provider has rendered, so unclaimed entries are unused.
 *              While it's loading or showing an error, most entries are unclaimed even though they're used,
 *              so no filter is added, which also avoids writing before the content has requested its state.
 */
export function useUnclaimedEntryFilter(ready: boolean): void {
  usePersistentStateFilter(ready ? removeUnclaimed : undefined);
}

export default useUnclaimedEntryFilter;
