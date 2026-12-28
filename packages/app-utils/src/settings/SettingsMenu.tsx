import React, {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { vsClose, dhUserIncognito, dhUser } from '@deephaven/icons';
import { Button, Logo } from '@deephaven/components';
import { type User } from '@deephaven/redux';
import {
  BROADCAST_CHANNEL_NAME,
  BROADCAST_LOGOUT_MESSAGE,
} from '@deephaven/jsapi-utils';
import { makeMessage } from '@deephaven/utils';
import LegalNotice from './LegalNotice';
import SettingsMenuSection from './SettingsMenuSection';
import { focusFirstInputInContainer } from './SettingsUtils';
import './SettingsMenu.css';

/** Scrolls the settings menu content to the given position */
export type SettingsMenuScrollTo = (x: number, y: number) => void;

export interface SettingsMenuSectionConfig {
  /** Unique key for the section. Also identifies the expanded section. */
  key: string;

  /** Title shown on the section's collapse trigger */
  title: ReactNode;

  /**
   * Content of the section. Pass a function if the content needs to scroll
   * the menu, e.g. to keep a newly added item in view.
   */
  content: ReactNode | ((scrollTo: SettingsMenuScrollTo) => ReactNode);
}

export type SettingsMenuUser = Pick<
  User,
  'name' | 'operateAs' | 'displayName' | 'image'
> & {
  permissions: Pick<User['permissions'], 'canLogout'>;
};

export interface SettingsMenuProps {
  /** Sections to show, in order */
  sections: readonly SettingsMenuSectionConfig[];

  /** Key of the section expanded when the menu opens. Defaults to the first section. */
  defaultExpandedSectionKey?: string;

  /** User shown in the menu header */
  user: SettingsMenuUser;

  /**
   * Called when the user clicks logout.
   * Defaults to broadcasting the logout message on the Deephaven broadcast channel.
   */
  onLogout?: () => void;

  /** Items shown at the top of the footer, before the legal notice */
  footer?: ReactNode;

  /** Logo shown in the footer before the Deephaven logo */
  footerLogo?: ReactNode;

  /** Called when the user closes the menu */
  onDone?: () => void;
}

function broadcastLogout(): void {
  const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  channel.postMessage(makeMessage(BROADCAST_LOGOUT_MESSAGE));
  channel.close();
}

/**
 * Settings menu shell with a user header, collapsible sections, and a footer.
 * Hosts choose the sections and footer content to show.
 */
export function SettingsMenu({
  sections,
  defaultExpandedSectionKey = sections[0]?.key,
  user,
  onLogout = broadcastLogout,
  footer,
  footerLogo,
  onDone,
}: SettingsMenuProps): ReactElement {
  const menuContentRef = useRef<HTMLDivElement>(null);
  const [expandedSectionKey, setExpandedSectionKey] = useState<
    string | undefined
  >(defaultExpandedSectionKey);

  useEffect(function focusFirstInputOnMount() {
    focusFirstInputInContainer(menuContentRef.current);
  }, []);

  const handleScrollTo = useCallback((x: number, y: number): void => {
    menuContentRef.current?.scrollTo(x, y);
  }, []);

  const handleSectionToggle = useCallback((sectionKey: string): void => {
    setExpandedSectionKey(prevKey =>
      prevKey === sectionKey ? undefined : sectionKey
    );
  }, []);

  const handleClose = useCallback((): void => {
    onDone?.();
  }, [onDone]);

  const userDisplayName = user.displayName ?? user.name;
  const hasUserImage = user.image != null && user.image !== '';
  const showUserName = userDisplayName !== '';

  return (
    <div className="app-settings-menu">
      <header className="app-settings-menu-header">
        <div className="user-info">
          <div className="user-image">
            {!hasUserImage && (
              <FontAwesomeIcon icon={dhUser} transform="grow-8" />
            )}
            {hasUserImage && <img src={user.image} alt={userDisplayName} />}
          </div>
          <div className="user-details">
            {showUserName && (
              <div className="user-name">
                {userDisplayName}
                {user.operateAs != null && user.name !== user.operateAs && (
                  <>
                    <span className="font-weight-light font-italic"> as </span>
                    <span className="operating-as-user">
                      <FontAwesomeIcon
                        icon={dhUserIncognito}
                        className="mr-1"
                      />
                      {user.operateAs}
                    </span>
                  </>
                )}
              </div>
            )}
            {user.permissions.canLogout && (
              <button type="button" className="btn btn-link" onClick={onLogout}>
                logout
              </button>
            )}
          </div>
        </div>
        <Button
          kind="ghost"
          className="btn-close-settings-menu"
          onClick={handleClose}
          icon={<FontAwesomeIcon icon={vsClose} transform="grow-4" />}
          tooltip="Close"
        />
      </header>
      <div className="app-settings-menu-content" ref={menuContentRef}>
        <h5>Settings</h5>

        <hr className="my-0" />

        {sections.map(({ key, title, content }) => (
          <SettingsMenuSection
            key={key}
            sectionKey={key}
            isExpanded={expandedSectionKey === key}
            title={title}
            onToggle={handleSectionToggle}
          >
            {typeof content === 'function' ? content(handleScrollTo) : content}
          </SettingsMenuSection>
        ))}

        <div className="app-settings-footer">
          <div className="app-settings-footer-section">
            {footer}
            <div className="app-settings-footer-item">
              <LegalNotice />
            </div>
          </div>
          {footerLogo != null && (
            <div className="app-settings-footer-section">{footerLogo}</div>
          )}
          <div className="app-settings-footer-section">
            <a
              target="_blank"
              rel="noreferrer noopener"
              href="https://deephaven.io"
              style={{
                display: 'block',
                width: '61.8%',
              }}
            >
              <Logo />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SettingsMenu;
