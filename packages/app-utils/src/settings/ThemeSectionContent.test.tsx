import React from 'react';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import { createMockStore } from '@deephaven/redux';
import ThemeSectionContent from './ThemeSectionContent';

jest.mock('@deephaven/components', () => ({
  ...(jest.requireActual('@deephaven/components') as Record<string, unknown>),
  ThemePicker: () => null,
  Picker: ({ label }: { label: string }) => <div>{label}</div>,
  useTheme: () => ({}),
}));

function renderContent(
  props: React.ComponentProps<typeof ThemeSectionContent>
) {
  return render(
    <Provider store={createMockStore()}>
      {/* eslint-disable-next-line react/jsx-props-no-spreading */}
      <ThemeSectionContent {...props} />
    </Provider>
  );
}

it('shows the table density picker by default', () => {
  renderContent({});
  expect(screen.getByText('Default table density')).toBeInTheDocument();
});

it('hides the table density picker if grid density is not editable', () => {
  renderContent({ isGridDensityEditable: false });
  expect(screen.queryByText('Default table density')).not.toBeInTheDocument();
});
