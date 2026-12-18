import React, {
  useRef,
  useEffect,
  useCallback,
  useState,
  useMemo,
  type ReactNode,
  type ReactElement,
} from 'react';
import classNames from 'classnames';
import {
  type DropdownAction,
  DropdownMenu,
  GLOBAL_SHORTCUTS,
} from '@deephaven/components';
import { SHORTCUTS as IRIS_GRID_SHORTCUTS } from '@deephaven/iris-grid';
import {
  dhInput,
  dhFilterSlash,
  dhTriangleDownSquare,
  vsLink,
  vsMarkdown,
  vsDeviceCamera,
} from '@deephaven/icons';
import { assertNotNull } from '@deephaven/utils';
import ControlType from './ControlType';
import ToolType from '../linker/ToolType';

const MINIMUM_DRAG_DISTANCE = 10;

interface DragSourceMenuItemProps {
  forwardedProps?: {
    iconElement: ReactNode;
    displayShortcut: string;
    isMouseSelected: boolean;
    isKeyboardSelected: boolean;
    closeMenu: () => void;
    menuItem: {
      action: (event?: MouseEvent) => void;
      title: string;
      disabled: boolean;
    };
  };
}

/**
 * helper component that renders a menu item
 * props are fowarded from ContextMenuItem
 * purpose is to add custom mouse handlers
 * for dragging panels directly from menu
 */

function DragSourceMenuItem(props: DragSourceMenuItemProps): JSX.Element {
  const { forwardedProps } = props;
  assertNotNull(forwardedProps, 'DragSourceMenuItem forwardedProps'); // These are added by the ContextMenuItem, but not used where we declare the items
  const {
    menuItem: { action, title, disabled: menuItemDisabled },
    iconElement,
    displayShortcut,
    isMouseSelected,
    isKeyboardSelected,
    closeMenu,
  } = forwardedProps;

  const startX = useRef<number>();
  const startY = useRef<number>();
  const startObject = useRef<EventTarget | null>(null);

  // used to prevent double clicking inserting an object twice
  const [disableDoubleClick, setDisableDoubleClick] = useState(false);

  const handleMouseMove = useCallback(
    (event: MouseEvent) => {
      if (
        startX.current != null &&
        startY.current != null &&
        startObject.current &&
        (Math.abs(startX.current - event.clientX) >= MINIMUM_DRAG_DISTANCE ||
          Math.abs(startY.current - event.clientY) >= MINIMUM_DRAG_DISTANCE)
      ) {
        setDisableDoubleClick(true);
        window.removeEventListener('mousemove', handleMouseMove);
        closeMenu();
        action(event);
        startObject.current = null; // null object so mouseUp can't fire
      }
    },
    [action, closeMenu]
  );

  function handleMouseDown(event: React.MouseEvent<HTMLButtonElement>): void {
    startX.current = event.clientX;
    startY.current = event.clientY;
    startObject.current = event.target;
    window.addEventListener('mousemove', handleMouseMove);
  }

  function handleMouseUp(event: React.MouseEvent<HTMLButtonElement>): void {
    // down and up need to occur on same object to constitute a click event
    if (startObject.current === event.target) {
      setDisableDoubleClick(true);
      closeMenu();
      action();
      window.removeEventListener('mousemove', handleMouseMove);
    }
    startObject.current = null; // null object so mousemove can't fire3
  }

  useEffect(
    // funny syntax after prettier, return function for the cleanup function
    function cleanUpMouseEventListener() {
      return function removeOldMouseMoveEventListener() {
        return window.removeEventListener('mousemove', handleMouseMove);
      };
    },
    [handleMouseMove]
  );

  return (
    <button
      type="button"
      className={classNames(
        'btn-context-menu',
        { disabled: menuItemDisabled },
        {
          active: isMouseSelected && !menuItemDisabled,
        },
        { 'keyboard-active': isKeyboardSelected && !menuItemDisabled }
      )}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
      disabled={disableDoubleClick}
    >
      <span className={classNames('icon')}>{iconElement}</span>
      <span className="title">{title}</span>
      <span className="shortcut">{displayShortcut}</span>
    </button>
  );
}

export interface AppControlsMenuProps {
  handleControlSelect: (type: string, event: Event) => void;
  handleToolSelect: (type: (typeof ToolType)[keyof typeof ToolType]) => void;
  onClearFilter: () => void;
  /**
   * Actions to add to the menu. Use `order` to place them among the built-in
   * actions, e.g. an order above 60 adds an action after Clear All Filters.
   */
  additionalActions?: DropdownAction[];
}

const EMPTY_ACTIONS: DropdownAction[] = [];

export function AppControlsMenu({
  handleControlSelect,
  handleToolSelect,
  onClearFilter,
  additionalActions = EMPTY_ACTIONS,
}: AppControlsMenuProps): ReactElement {
  const controlMenuActions: DropdownAction[] = useMemo(
    () => [
      {
        title: 'Input Filter',
        icon: dhInput,
        menuElement: <DragSourceMenuItem />,
        action: (dragEvent: Event) => {
          handleControlSelect(ControlType.INPUT_FILTER, dragEvent);
        },
        order: 10,
      },
      {
        title: 'Dropdown Filter',
        icon: dhTriangleDownSquare,
        menuElement: <DragSourceMenuItem />,
        action: (dragEvent: Event) => {
          handleControlSelect(ControlType.DROPDOWN_FILTER, dragEvent);
        },
        order: 15,
      },
      {
        title: 'Markdown Widget',
        icon: vsMarkdown,
        menuElement: <DragSourceMenuItem />,
        action: (dragEvent: Event) => {
          handleControlSelect(ControlType.MARKDOWN, dragEvent);
        },
        order: 20,
      },
      {
        title: 'Filter Sets',
        icon: vsDeviceCamera,
        menuElement: <DragSourceMenuItem />,
        action: (dragEvent: Event) => {
          handleControlSelect(ControlType.FILTER_SET_MANAGER, dragEvent);
        },
        order: 25,
      },
      {
        disabled: true,
        menuElement: <div className="context-menu-group-header">Tools</div>,
        order: 30,
      },
      {
        title: 'Linker',
        icon: vsLink,
        action: () => {
          handleToolSelect(ToolType.LINKER);
        },
        order: 40,
        shortcut: GLOBAL_SHORTCUTS.LINKER,
      },
      {
        disabled: true,
        menuElement: <div className="context-menu-group-header">Actions</div>,
        order: 50,
      },
      {
        title: 'Clear All Filters',
        icon: dhFilterSlash,
        action: () => {
          onClearFilter();
        },
        order: 60,
        shortcut: IRIS_GRID_SHORTCUTS.TABLE.CLEAR_ALL_FILTERS,
      },
      ...additionalActions,
    ],
    [handleControlSelect, handleToolSelect, onClearFilter, additionalActions]
  );

  return (
    <DropdownMenu
      popperClassName="controls-menu-popper"
      actions={controlMenuActions}
    />
  );
}

export default AppControlsMenu;
