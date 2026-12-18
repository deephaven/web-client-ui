import React, {
  Fragment,
  type ReactElement,
  useCallback,
  useMemo,
} from 'react';
import {
  Button,
  ContextualHelp,
  Heading,
  Content,
  CopyButton,
  GLOBAL_SHORTCUTS,
} from '@deephaven/components';
import { type ServerConfigValues, type User, store } from '@deephaven/redux';
import { type PluginModuleMap } from '@deephaven/plugin';
import { exportLogs, logHistory } from '@deephaven/log';
import {
  SettingsMenu as SettingsMenuShell,
  getDefaultSettingsSections,
} from '@deephaven/app-utils';
import {
  getFormattedPluginInfo,
  getFormattedVersionInfo,
} from './SettingsUtils';

interface SettingsMenuProps {
  serverConfigValues: ServerConfigValues;
  pluginData: PluginModuleMap;
  user: User;
  onDone?: () => void;
}

function getRow(text: string, ver?: string): JSX.Element {
  return (
    <Fragment key={text}>
      <div>{text}</div>
      <div>{ver}</div>
    </Fragment>
  );
}

export function SettingsMenu({
  serverConfigValues,
  pluginData,
  user,
  onDone,
}: SettingsMenuProps): ReactElement {
  const sections = useMemo(() => getDefaultSettingsSections(), []);

  const handleExportSupportLogs = useCallback((): void => {
    const pluginInfo = getFormattedPluginInfo(pluginData);
    exportLogs(
      logHistory,
      {
        uiVersion: import.meta.env.npm_package_version,
        userAgent: navigator.userAgent,
        ...Object.fromEntries(serverConfigValues),
        pluginInfo,
      },
      store.getState()
    );
  }, [pluginData, serverConfigValues]);

  const supportLink = import.meta.env.VITE_SUPPORT_LINK;
  const docsLink = import.meta.env.VITE_DOCS_LINK;
  const versionInfo = getFormattedVersionInfo(serverConfigValues);
  const pluginInfo = getFormattedPluginInfo(pluginData);
  const deephavenVersion = serverConfigValues.get('deephaven.version');
  const copyShortcut = GLOBAL_SHORTCUTS.COPY_VERSION_INFO.getDisplayText();

  const footer = (
    <>
      <div className="app-settings-footer-item">
        <div className="font-weight-bold">Support</div>
        <div>
          GitHub:&nbsp;
          <a
            href={supportLink}
            className="custom-link"
            target="_blank"
            rel="noopener noreferrer"
          >
            {supportLink}
          </a>
        </div>
        <Button
          kind="tertiary"
          className="mt-2 py-2"
          onClick={handleExportSupportLogs}
        >
          Export Logs
        </Button>
      </div>
      <div className="app-settings-footer-item">
        <div className="font-weight-bold">Documentation</div>
        <a
          target="_blank"
          rel="noreferrer noopener"
          href={docsLink}
          className="custom-link"
        >
          {docsLink}
        </a>
      </div>
      <div className="app-settings-footer-item">
        <div className="font-weight-bold">Version</div>
        <span className="d-inline-block text-muted">
          {deephavenVersion}
          <ContextualHelp variant="info">
            <Heading>Version Info</Heading>
            <Content>
              <div className="detailed-server-config">
                {Object.entries(versionInfo).map(([key, value]) =>
                  getRow(key, value)
                )}
              </div>
              <CopyButton
                copy={Object.entries({
                  ...versionInfo,
                  ...pluginInfo,
                })
                  .map(([key, value]) => `${key}: ${value}`)
                  .join('\n')}
              >
                Copy Versions{' '}
                <small className="text-muted">({copyShortcut})</small>
              </CopyButton>
            </Content>
          </ContextualHelp>
        </span>
      </div>
      <div className="app-settings-footer-item">
        <div className="font-weight-bold">Plugins</div>
        <div className="container">
          {Array.from(pluginData.entries())
            .filter(plugin => plugin[1].version !== undefined)
            .map(([key, value]) => (
              <div
                key={key}
                className="row justify-content-start align-items-center"
              >
                <div className="col pl-0">
                  <span className="my-0 text-truncate">{key}</span>
                </div>
                <div className="col-auto">
                  <span>{value?.version}</span>
                </div>
              </div>
            ))}
        </div>
      </div>
    </>
  );

  return (
    <SettingsMenuShell
      sections={sections}
      user={user}
      footer={footer}
      onDone={onDone}
    />
  );
}

export default SettingsMenu;
