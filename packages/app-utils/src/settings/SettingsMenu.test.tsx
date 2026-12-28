import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  SettingsMenu,
  type SettingsMenuSectionConfig,
  type SettingsMenuUser,
} from './SettingsMenu';

const USER: SettingsMenuUser = {
  name: 'test-user',
  operateAs: 'test-user',
  displayName: 'Test User',
  permissions: { canLogout: true },
};

const SECTIONS: SettingsMenuSectionConfig[] = [
  { key: 'a', title: 'Section A', content: <div>Content A</div> },
  { key: 'b', title: 'Section B', content: <div>Content B</div> },
];

function isCollapsed(text: string): boolean {
  const classList = screen.getByText(text).parentElement?.classList;
  return (
    classList?.contains('collapse') === true && !classList.contains('show')
  );
}

function renderMenu(props: Partial<React.ComponentProps<typeof SettingsMenu>>) {
  // eslint-disable-next-line react/jsx-props-no-spreading
  return render(<SettingsMenu sections={SECTIONS} user={USER} {...props} />);
}

it('expands the first section by default', () => {
  renderMenu({});
  expect(isCollapsed('Content A')).toBe(false);
  expect(isCollapsed('Content B')).toBe(true);
});

it('expands the default expanded section', () => {
  renderMenu({ defaultExpandedSectionKey: 'b' });
  expect(isCollapsed('Content A')).toBe(true);
  expect(isCollapsed('Content B')).toBe(false);
});

it('expands only the toggled section', async () => {
  const user = userEvent.setup();
  renderMenu({});
  await user.click(screen.getByRole('button', { name: 'Section B' }));
  await waitFor(() => expect(isCollapsed('Content A')).toBe(true));
  await waitFor(() => expect(isCollapsed('Content B')).toBe(false));
});

it('passes a scroll function to function content', () => {
  const content = jest.fn(() => <div>Function content</div>);
  renderMenu({ sections: [{ key: 'f', title: 'Function', content }] });
  expect(screen.getByText('Function content')).toBeInTheDocument();
  expect(content).toHaveBeenCalledWith(expect.any(Function));
});

it('calls onLogout when logout is clicked', async () => {
  const user = userEvent.setup();
  const onLogout = jest.fn();
  renderMenu({ onLogout });
  await user.click(screen.getByRole('button', { name: 'logout' }));
  expect(onLogout).toHaveBeenCalledTimes(1);
});

it('hides logout if the user cannot logout', () => {
  renderMenu({ user: { ...USER, permissions: { canLogout: false } } });
  expect(
    screen.queryByRole('button', { name: 'logout' })
  ).not.toBeInTheDocument();
});

it('shows the user and who they are operating as', () => {
  renderMenu({ user: { ...USER, operateAs: 'other-user' } });
  expect(screen.getByText('Test User')).toBeInTheDocument();
  expect(screen.getByText('other-user')).toBeInTheDocument();
});

it('renders the footer and footer logo', () => {
  renderMenu({
    footer: <div>Custom footer</div>,
    footerLogo: <div>Custom logo</div>,
  });
  expect(screen.getByText('Custom footer')).toBeInTheDocument();
  expect(screen.getByText('Custom logo')).toBeInTheDocument();
});

it('calls onDone when closed', async () => {
  const user = userEvent.setup();
  const onDone = jest.fn();
  renderMenu({ onDone });
  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(onDone).toHaveBeenCalledTimes(1);
});
