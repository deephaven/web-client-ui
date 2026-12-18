import React, { useCallback } from 'react';
import {
  Item,
  type ItemKey,
  Picker,
  ThemePicker,
  useTheme,
} from '@deephaven/components';
import Log from '@deephaven/log';
import { assertNotNull } from '@deephaven/utils';
import { getSettings, updateSettings } from '@deephaven/redux';
import { useAppSelector } from '@deephaven/dashboard';
import useSettingsDispatch from './useSettingsDispatch';

const log = Log.module('ThemeSectionContent');

export interface ThemeSectionContentProps {
  /** Whether the user can change the default table density. Hidden if false. */
  isGridDensityEditable?: boolean;
}

export function ThemeSectionContent({
  isGridDensityEditable = true,
}: ThemeSectionContentProps): JSX.Element {
  const theme = useTheme();
  const settings = useAppSelector(getSettings);
  const dispatch = useSettingsDispatch();

  const updateDensity = useCallback(
    (density: ItemKey | null) => {
      if (
        density !== 'regular' &&
        density !== 'compact' &&
        density !== 'spacious'
      ) {
        throw new Error(`Invalid grid density value: ${density}`);
      }
      dispatch(updateSettings({ gridDensity: density })).catch(error =>
        log.error('Unable to save settings', error)
      );
    },
    [dispatch]
  );

  const density = settings.gridDensity;

  assertNotNull(theme, 'ThemeContext value is null');

  return (
    <>
      <ThemePicker />
      {isGridDensityEditable && (
        <Picker
          label="Default table density"
          selectedKey={density}
          onChange={updateDensity}
        >
          <Item key="regular">Regular</Item>
          <Item key="compact">Compact</Item>
          <Item key="spacious">Spacious</Item>
        </Picker>
      )}
    </>
  );
}

export default ThemeSectionContent;
