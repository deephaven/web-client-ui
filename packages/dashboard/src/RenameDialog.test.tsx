import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import RenameDialog from './RenameDialog';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

function renderShownDialog(parentKeyDown = jest.fn()): HTMLInputElement {
  const dialog = (isShown: boolean) => (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div onKeyDown={parentKeyDown}>
      <RenameDialog
        isShown={isShown}
        itemType="Dashboard"
        value="My Dashboard"
        onSubmit={jest.fn()}
        onCancel={jest.fn()}
      />
    </div>
  );
  const { rerender } = render(dialog(false));
  act(() => {
    rerender(dialog(true));
  });
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  return screen.getByLabelText('Rename Dashboard');
}

it('selects the current name when shown', () => {
  const input = renderShownDialog();

  expect(input).toHaveFocus();
  expect(input.selectionStart).toBe(0);
  expect(input.selectionEnd).toBe('My Dashboard'.length);
});

it('does not pass key presses on to its container', () => {
  const parentKeyDown = jest.fn();
  const input = renderShownDialog(parentKeyDown);

  fireEvent.keyDown(input, { key: 'a' });

  expect(parentKeyDown).not.toHaveBeenCalled();
});
