import React, { useCallback, useState } from 'react';
import {
  Switch,
  ActionButton,
  Icon,
  Text,
  ContextualHelp,
  Heading,
  Content,
} from '@deephaven/components';
import { useAppSelector } from '@deephaven/dashboard';
import Log from '@deephaven/log';
import { getNotebookSettings, updateNotebookSettings } from '@deephaven/redux';
import { vsSettings } from '@deephaven/icons';
import {
  MonacoProviders,
  RuffSettingsModal,
  RUFF_DEFAULT_SETTINGS,
} from '@deephaven/console';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import useSettingsDispatch from './useSettingsDispatch';

const log = Log.module('EditorSectionContent');

function handleSaveError(error: unknown): void {
  log.error('Unable to save notebook settings', error);
}

export interface EditorSectionContentProps {
  /**
   * Ruff settings used when the user hasn't customized them.
   * Defaults to the Ruff settings bundled with the console.
   */
  ruffDefaultSettings?: Record<string, unknown>;

  /** Whether the user can toggle Ruff and change its settings. Read-only if false. */
  isRuffEditable?: boolean;
}

export function EditorSectionContent({
  ruffDefaultSettings = RUFF_DEFAULT_SETTINGS,
  isRuffEditable = true,
}: EditorSectionContentProps): JSX.Element {
  const notebookSettings = useAppSelector(getNotebookSettings);
  const dispatch = useSettingsDispatch();
  const {
    isMinimapEnabled,
    formatOnSave,
    python: { linter: ruffSettings = {} } = {},
  } = notebookSettings;
  const { isEnabled: ruffEnabled, config: ruffConfig = ruffDefaultSettings } =
    ruffSettings;

  const handleMinimapChange = useCallback(
    (newValue: boolean) => {
      dispatch(updateNotebookSettings({ isMinimapEnabled: newValue })).catch(
        handleSaveError
      );
    },
    [dispatch]
  );

  const handleFormatOnSaveChange = useCallback(
    (newValue: boolean) => {
      dispatch(updateNotebookSettings({ formatOnSave: newValue })).catch(
        handleSaveError
      );
    },
    [dispatch]
  );

  const handleRuffEnabledChange = useCallback(
    (newValue: boolean) => {
      dispatch(
        updateNotebookSettings({
          python: { linter: { ...ruffSettings, isEnabled: newValue } },
        })
      ).catch(handleSaveError);
      MonacoProviders.isRuffEnabled = newValue;
      MonacoProviders.setRuffSettings(ruffConfig);
    },
    [dispatch, ruffSettings, ruffConfig]
  );

  const handleRuffConfigChange = useCallback(
    (newValue: Record<string, unknown>) => {
      dispatch(
        updateNotebookSettings({
          python: {
            linter: {
              ...ruffSettings,
              config:
                JSON.stringify(newValue) === JSON.stringify(ruffDefaultSettings)
                  ? undefined
                  : newValue,
            },
          },
        })
      ).catch(handleSaveError);
      MonacoProviders.setRuffSettings(newValue);
    },
    [dispatch, ruffSettings, ruffDefaultSettings]
  );

  const val = JSON.stringify(ruffConfig, null, 2);

  const [isRuffSettingsOpen, setIsRuffSettingsOpen] = useState(false);

  const handleRuffSettingsClose = useCallback(() => {
    setIsRuffSettingsOpen(false);
  }, []);

  const handleRuffSettingsSave = useCallback(
    (v: Record<string, unknown>) => {
      handleRuffConfigChange(v);
      handleRuffSettingsClose();
    },
    [handleRuffConfigChange, handleRuffSettingsClose]
  );

  return (
    <>
      <div className="app-settings-menu-description">
        Customize the notebook editor.
      </div>

      <div className="form-row pl-1">
        <Switch isSelected={isMinimapEnabled} onChange={handleMinimapChange}>
          Enable Minimap
        </Switch>
      </div>
      <div className="form-row align-items-center pl-1">
        <Switch
          isSelected={formatOnSave}
          onChange={handleFormatOnSaveChange}
          margin={0}
        >
          Format on Save
        </Switch>
        <ContextualHelp variant="info">
          <Heading>Format on Save</Heading>
          <Content>
            <Text>
              The Ruff settings control formatting options. Notebooks can be
              formatted manually using the right-click context menu.
            </Text>
          </Content>
        </ContextualHelp>
      </div>
      <div className="form-row pl-1">
        <Switch
          isDisabled={!isRuffEditable}
          isSelected={ruffEnabled}
          onChange={handleRuffEnabledChange}
          marginEnd={0}
        >
          Enable Ruff Python Linter
        </Switch>
      </div>
      <div className="form-row pl-1">
        <ActionButton onPress={() => setIsRuffSettingsOpen(true)}>
          <Icon>
            <FontAwesomeIcon icon={vsSettings} />
          </Icon>
          <Text>{isRuffEditable ? 'Customize' : 'View'} Ruff Settings</Text>
        </ActionButton>
      </div>
      {isRuffSettingsOpen && (
        <RuffSettingsModal
          text={val}
          isOpen={isRuffSettingsOpen}
          onClose={handleRuffSettingsClose}
          onSave={handleRuffSettingsSave}
          defaultSettings={ruffDefaultSettings}
          readOnly={!isRuffEditable}
        />
      )}
    </>
  );
}

export default EditorSectionContent;
