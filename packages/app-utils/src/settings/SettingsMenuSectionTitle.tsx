import React, { type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { type IconDefinition } from '@deephaven/icons';

export interface SettingsMenuSectionTitleProps {
  icon: IconDefinition;
  children: ReactNode;
}

/** Title for a settings menu section, with an icon before the text */
export function SettingsMenuSectionTitle({
  icon,
  children,
}: SettingsMenuSectionTitleProps): JSX.Element {
  return (
    <>
      <FontAwesomeIcon icon={icon} transform="grow-4" className="mr-2" />
      {children}
    </>
  );
}

export default SettingsMenuSectionTitle;
