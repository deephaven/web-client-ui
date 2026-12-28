import { useDispatch } from 'react-redux';
import type { AnyAction } from 'redux';
import type { ThunkDispatch } from 'redux-thunk';
import type { RootState } from '@deephaven/redux';

/**
 * Dispatch that returns the result of thunk actions, so callers can handle
 * failures from async actions like `updateSettings`.
 */
export const useSettingsDispatch: () => ThunkDispatch<
  RootState,
  unknown,
  AnyAction
> = useDispatch;

export default useSettingsDispatch;
