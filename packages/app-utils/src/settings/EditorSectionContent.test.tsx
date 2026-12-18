import React from 'react';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import { createMockStore } from '@deephaven/redux';
import EditorSectionContent from './EditorSectionContent';

function renderContent(
  props: React.ComponentProps<typeof EditorSectionContent>
) {
  return render(
    <Provider store={createMockStore()}>
      {/* eslint-disable-next-line react/jsx-props-no-spreading */}
      <EditorSectionContent {...props} />
    </Provider>
  );
}

it('lets the user customize Ruff by default', () => {
  renderContent({});
  expect(
    screen.getByRole('switch', { name: 'Enable Ruff Python Linter' })
  ).toBeEnabled();
  expect(
    screen.getByRole('button', { name: 'Customize Ruff Settings' })
  ).toBeInTheDocument();
});

it('only lets the user view Ruff settings if Ruff is not editable', () => {
  renderContent({ isRuffEditable: false });
  expect(
    screen.getByRole('switch', { name: 'Enable Ruff Python Linter' })
  ).toBeDisabled();
  expect(
    screen.getByRole('button', { name: 'View Ruff Settings' })
  ).toBeInTheDocument();
});
