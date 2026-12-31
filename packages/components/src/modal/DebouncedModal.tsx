import React from 'react';
import { useDebouncedValue } from '@deephaven/react-hooks';

export type DebouncedModalProps = {
  /** Whether to block interaction immediately */
  blockInteraction?: boolean;

  /** Children to render after the alloted debounce time */
  children: React.ReactElement;

  /** Time to debounce */
  debounceMs: number;

  /**
   * Will render the `children` `debounceMs` after `isOpen` is set to `true.
   * Will stop rendering immediately after `isOpen` is set to `false`.
   */
  isOpen?: boolean;
};

/**
 * Display a modal after a debounce time. Blocks the screen from interaction immediately,
 * but then waits the set debounce time before rendering the modal.
 * @deprecated Wraps the deprecated `Modal` components. Use Spectrum's `Dialog`
 * inside a `DialogContainer` instead.
 */
function DebouncedModal({
  blockInteraction = true,
  children,
  debounceMs,
  isOpen = false,
}: DebouncedModalProps): JSX.Element {
  const { value: debouncedIsOpen } = useDebouncedValue(isOpen, debounceMs);

  return (
    <>
      {blockInteraction && isOpen && (
        <div
          className="modal-backdrop"
          style={{ backgroundColor: 'transparent' }}
          data-testid="debounced-modal-backdrop"
        />
      )}
      {React.cloneElement(children, { isOpen: isOpen && debouncedIsOpen })}
    </>
  );
}

export default DebouncedModal;
