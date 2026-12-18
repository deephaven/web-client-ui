import React from 'react';
import {
  vsFileCode,
  vsLayers,
  vsPaintcan,
  vsRecordKeys,
  vsTools,
  vsWatch,
} from '@deephaven/icons';
import AdvancedSectionContent from './AdvancedSectionContent';
import ColumnSpecificSectionContent from './ColumnSpecificSectionContent';
import EditorSectionContent, {
  type EditorSectionContentProps,
} from './EditorSectionContent';
import FormattingSectionContent, {
  type FormattingSectionContentOwnProps,
} from './FormattingSectionContent';
import ShortcutSectionContent from './ShortcutsSectionContent';
import ThemeSectionContent, {
  type ThemeSectionContentProps,
} from './ThemeSectionContent';
import { type SettingsMenuSectionConfig } from './SettingsMenu';
import SettingsMenuSectionTitle from './SettingsMenuSectionTitle';

export const SETTINGS_MENU_SECTION_KEYS = Object.freeze({
  formatting: 'SettingsMenu.formatting',
  columnFormatting: 'SettingsMenu.columnFormatting',
  theme: 'SettingsMenu.theme',
  editor: 'SettingsMenu.editor',
  shortcuts: 'SettingsMenu.shortcuts',
  advanced: 'SettingsMenu.advanced',
  application: 'ApplicationMenu.settings',
});

export function makeFormattingSection(
  props: FormattingSectionContentOwnProps = {}
): SettingsMenuSectionConfig {
  return {
    key: SETTINGS_MENU_SECTION_KEYS.formatting,
    title: (
      <SettingsMenuSectionTitle icon={vsWatch}>
        Default Format &amp; Time zone
      </SettingsMenuSectionTitle>
    ),
    // eslint-disable-next-line react/jsx-props-no-spreading
    content: <FormattingSectionContent {...props} />,
  };
}

export function makeColumnFormattingSection(): SettingsMenuSectionConfig {
  return {
    key: SETTINGS_MENU_SECTION_KEYS.columnFormatting,
    title: (
      <SettingsMenuSectionTitle icon={vsLayers}>
        Format by Column Name &amp; Type
      </SettingsMenuSectionTitle>
    ),
    content: scrollTo => <ColumnSpecificSectionContent scrollTo={scrollTo} />,
  };
}

export function makeThemeSection(
  props: ThemeSectionContentProps = {}
): SettingsMenuSectionConfig {
  return {
    key: SETTINGS_MENU_SECTION_KEYS.theme,
    title: (
      <SettingsMenuSectionTitle icon={vsPaintcan}>
        Theme
      </SettingsMenuSectionTitle>
    ),
    // eslint-disable-next-line react/jsx-props-no-spreading
    content: <ThemeSectionContent {...props} />,
  };
}

export function makeEditorSection(
  props: EditorSectionContentProps = {}
): SettingsMenuSectionConfig {
  return {
    key: SETTINGS_MENU_SECTION_KEYS.editor,
    title: (
      <SettingsMenuSectionTitle icon={vsFileCode}>
        Editor
      </SettingsMenuSectionTitle>
    ),
    // eslint-disable-next-line react/jsx-props-no-spreading
    content: <EditorSectionContent {...props} />,
  };
}

export function makeShortcutsSection(): SettingsMenuSectionConfig {
  return {
    key: SETTINGS_MENU_SECTION_KEYS.shortcuts,
    title: (
      <SettingsMenuSectionTitle icon={vsRecordKeys}>
        Keyboard Shortcuts
      </SettingsMenuSectionTitle>
    ),
    content: <ShortcutSectionContent />,
  };
}

export function makeAdvancedSection(): SettingsMenuSectionConfig {
  return {
    key: SETTINGS_MENU_SECTION_KEYS.advanced,
    title: (
      <SettingsMenuSectionTitle icon={vsTools}>
        Advanced
      </SettingsMenuSectionTitle>
    ),
    content: <AdvancedSectionContent />,
  };
}

/**
 * Get the settings sections shown by default, in order.
 * Hosts can insert their own sections or replace these with customized ones.
 */
export function getDefaultSettingsSections(): SettingsMenuSectionConfig[] {
  return [
    makeFormattingSection(),
    makeColumnFormattingSection(),
    makeThemeSection(),
    makeEditorSection(),
    makeShortcutsSection(),
    makeAdvancedSection(),
  ];
}
