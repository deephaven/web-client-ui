import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppControlsMenu, type AppControlsMenuProps } from './AppControlsMenu';

function renderMenu(props: Partial<AppControlsMenuProps> = {}): void {
  render(
    <button type="button">
      Controls
      <AppControlsMenu
        handleControlSelect={jest.fn()}
        handleToolSelect={jest.fn()}
        onClearFilter={jest.fn()}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...props}
      />
    </button>
  );
}

function getMenuItemTitles(): string[] {
  return [...document.querySelectorAll('.btn-context-menu .title')].map(
    element => element.textContent ?? ''
  );
}

it('adds additional actions to the menu at their order', async () => {
  const user = userEvent.setup();
  const onResetReplicas = jest.fn();
  renderMenu({
    additionalActions: [
      { title: 'Reset All Replicas', action: onResetReplicas, order: 70 },
    ],
  });

  await user.click(screen.getByRole('button', { name: 'Controls' }));

  const titles = getMenuItemTitles();
  expect(titles.indexOf('Reset All Replicas')).toBe(
    titles.indexOf('Clear All Filters') + 1
  );

  await user.click(screen.getByText('Reset All Replicas'));
  expect(onResetReplicas).toHaveBeenCalledTimes(1);
});

it('shows only the built-in actions by default', async () => {
  const user = userEvent.setup();
  renderMenu();

  await user.click(screen.getByRole('button', { name: 'Controls' }));

  expect(getMenuItemTitles()).toEqual([
    'Input Filter',
    'Dropdown Filter',
    'Markdown Widget',
    'Filter Sets',
    'Linker',
    'Clear All Filters',
  ]);
});
