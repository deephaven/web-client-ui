import type { ServerConfigValues } from '@deephaven/redux';
import Bowser from 'bowser';
import { type PluginModuleMap } from '@deephaven/plugin';

/**
 * Get an object containing all version information formatted for display
 * @param serverConfigValues The server config values
 * @returns The formatted version info or "Unknown" for any value not available
 */
export function getFormattedVersionInfo(
  serverConfigValues: ServerConfigValues
): Record<string, string> {
  const ua = Bowser.parse(window.navigator.userAgent);
  const browser = `${ua.browser.name ?? ''} ${
    // use only the major version and minor version, rest is usually empty 120.1.0.0 -> 120.1
    Number(parseFloat(ua.browser.version ?? '')) || ''
  }`;
  const os = `${ua.os.name ?? ''} ${ua.os.version ?? ''}`;
  const pythonVersion = serverConfigValues.get('python.version') ?? '';
  return {
    'Engine Version': serverConfigValues.get('deephaven.version') ?? 'Unknown',
    'Web UI Version': import.meta.env.npm_package_version ?? 'Unknown',
    // Python version is only available in python sessions
    ...(pythonVersion !== '' ? { 'Python Version': pythonVersion } : {}),
    'Java Version': serverConfigValues.get('java.version') ?? 'Unknown',
    'Groovy Version': serverConfigValues.get('groovy.version') ?? 'Unknown',
    'Barrage Version': serverConfigValues.get('barrage.version') ?? 'Unknown',
    'Browser Name': browser.trim() || 'Unknown',
    'User Agent OS': os.trim() || 'Unknown',
  };
}

/**
 * Get an object containing all JS plugin information formatted for display
 * @param serverConfigValues The information for all plugins
 * @returns The formatted mapping from plugin name to version
 */
export function getFormattedPluginInfo(
  pluginDataValues: PluginModuleMap
): Record<string, string> {
  return Array.from(pluginDataValues.entries())
    .filter(plugin => plugin[1].version !== undefined)
    .reduce((acc, [key, value]) => ({ ...acc, [key]: value.version }), {});
}
