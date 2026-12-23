import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Log from '@deephaven/log';
import { TestUtils } from '@deephaven/test-utils';
import {
  type PersistentState,
  type PersistentStateFilter,
  PersistentStateProvider,
} from './PersistentStateContext';
import usePersistentState, {
  type PersistentStateMigration,
} from './usePersistentState';
import PersistentStateFilterView from './PersistentStateFilterView';
import { FiberProvider } from './useFiber';
import { PanelIdContext } from './usePanelId';

function BasicTestComponent({
  label,
  useInitializerFunction = false,
  type = `test-${label}`,
  version = 1,
  migrations,
  deleteOnUnmount,
}: {
  label: string;
  useInitializerFunction?: boolean;
  type?: string;
  version?: number;
  migrations?: PersistentStateMigration[];
  deleteOnUnmount?: boolean;
  /** Not used by the component; useDhId reads it from React's internal copy of the props */
  // eslint-disable-next-line react/no-unused-prop-types
  __dhId?: string;
}) {
  const [state, setState] = usePersistentState(
    useInitializerFunction ? () => `default-${label}` : `default-${label}`,
    {
      type,
      version,
      migrations,
      deleteOnUnmount,
    }
  );
  return (
    <div>
      <span>{`${state}`}</span>
      <button type="button" onClick={() => setState(`updated-${label}`)}>
        Update {label}
      </button>
    </div>
  );
}

const FooBarBaz = (
  <>
    <BasicTestComponent label="foo" />
    <span>FizzBuzz</span>
    <BasicTestComponent label="bar" />
    <div>
      <BasicTestComponent label="baz" />
    </div>
  </>
);

function createWrapper({
  initialState = [],
  onChange = jest.fn(),
}: {
  initialState?: [string, PersistentState][];
  onChange?: (state: [string, PersistentState][]) => void;
}) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <FiberProvider>
        <PanelIdContext.Provider value="test-panel">
          <PersistentStateProvider
            initialState={initialState}
            onChange={onChange}
          >
            {children}
          </PersistentStateProvider>
        </PanelIdContext.Provider>
      </FiberProvider>
    );
  };
}

describe('usePersistentState', () => {
  it('should initialize state if no previous initialState', () => {
    const mockOnChange = jest.fn();

    render(FooBarBaz, {
      wrapper: createWrapper({ onChange: mockOnChange }),
    });

    expect(screen.getByText('default-foo')).toBeInTheDocument();
    expect(screen.getByText('default-bar')).toBeInTheDocument();
    expect(screen.getByText('default-baz')).toBeInTheDocument();
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'default-foo' })],
      ['.::test-bar', expect.objectContaining({ state: 'default-bar' })],
      ['.::test-baz', expect.objectContaining({ state: 'default-baz' })],
    ]);
  });

  it('should support function state initializer if no previous initialState', () => {
    const mockOnChange = jest.fn();

    render(
      <>
        <BasicTestComponent label="foo" useInitializerFunction />
        <BasicTestComponent label="bar" useInitializerFunction />
        <BasicTestComponent label="baz" />
      </>,
      {
        wrapper: createWrapper({ onChange: mockOnChange }),
      }
    );

    expect(screen.getByText('default-foo')).toBeInTheDocument();
    expect(screen.getByText('default-bar')).toBeInTheDocument();
    expect(screen.getByText('default-baz')).toBeInTheDocument();
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'default-foo' })],
      ['.::test-bar', expect.objectContaining({ state: 'default-bar' })],
      ['.::test-baz', expect.objectContaining({ state: 'default-baz' })],
    ]);
  });

  it('should update state and trigger onChange', async () => {
    const mockOnChange = jest.fn();

    render(FooBarBaz, {
      wrapper: createWrapper({ onChange: mockOnChange }),
    });

    await userEvent.click(screen.getByRole('button', { name: 'Update bar' }));

    expect(screen.getByText('updated-bar')).toBeInTheDocument();
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'default-foo' })],
      ['.::test-bar', expect.objectContaining({ state: 'updated-bar' })],
      ['.::test-baz', expect.objectContaining({ state: 'default-baz' })],
    ]);
  });

  it('should use persisted state if available', () => {
    render(FooBarBaz, {
      wrapper: createWrapper({
        initialState: [
          [
            'test-panel::test-foo',
            { type: 'test-foo', version: 1, state: 'persisted-foo' },
          ],
          [
            'test-panel::test-bar',
            { type: 'test-bar', version: 1, state: 'persisted-bar' },
          ],
        ],
      }),
    });

    expect(screen.getByText('persisted-foo')).toBeInTheDocument();
    expect(screen.getByText('persisted-bar')).toBeInTheDocument();
    expect(screen.getByText('default-baz')).toBeInTheDocument();
  });

  it('should only call onChange if state changes', async () => {
    const mockOnChange = jest.fn();

    render(FooBarBaz, {
      wrapper: createWrapper({ onChange: mockOnChange }),
    });

    await userEvent.click(screen.getByRole('button', { name: 'Update foo' }));

    mockOnChange.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Update foo' }));

    expect(mockOnChange).not.toHaveBeenCalled();
  });

  it('should load a saved undefined state and remove the empty entry', () => {
    const mockOnChange = jest.fn();
    render(FooBarBaz, {
      wrapper: createWrapper({
        onChange: mockOnChange,
        initialState: [
          ['.::test-foo', { type: 'test-foo', version: 1, state: undefined }],
          [
            '.::test-bar',
            { type: 'test-bar', version: 1, state: 'persisted-bar' },
          ],
        ],
      }),
    });

    expect(screen.getByText('undefined')).toBeInTheDocument();
    expect(screen.getByText('persisted-bar')).toBeInTheDocument();
    expect(screen.getByText('default-baz')).toBeInTheDocument();
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-bar', expect.objectContaining({ state: 'persisted-bar' })],
      ['.::test-baz', expect.objectContaining({ state: 'default-baz' })],
    ]);
  });

  it('should not persist undefined state', async () => {
    function UndefinedComponent() {
      const [state, setState] = usePersistentState<string | undefined>(
        undefined,
        { type: 'test-undefined', version: 1 }
      );
      return (
        <div>
          <span>{`${state}`}</span>
          <button type="button" onClick={() => setState('set')}>
            Set
          </button>
          <button type="button" onClick={() => setState(undefined)}>
            Clear
          </button>
        </div>
      );
    }
    const mockOnChange = jest.fn();

    render(
      <>
        <UndefinedComponent />
        <BasicTestComponent label="foo" />
      </>,
      { wrapper: createWrapper({ onChange: mockOnChange }) }
    );

    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'default-foo' })],
    ]);

    await userEvent.click(screen.getByRole('button', { name: 'Set' }));
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-undefined', expect.objectContaining({ state: 'set' })],
      ['.::test-foo', expect.objectContaining({ state: 'default-foo' })],
    ]);

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'default-foo' })],
    ]);

    mockOnChange.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Update foo' }));
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'updated-foo' })],
    ]);
  });

  it('should not persist a saved undefined state for a component that has not mounted', async () => {
    const mockOnChange = jest.fn();

    const { rerender } = render(
      <>
        <BasicTestComponent key="bar" label="bar" />
        <BasicTestComponent key="baz" label="baz" />
      </>,
      {
        wrapper: createWrapper({
          onChange: mockOnChange,
          initialState: [
            [
              'test-panel::test-foo',
              { type: 'test-foo', version: 1, state: undefined },
            ],
            [
              'test-panel::test-bar',
              { type: 'test-bar', version: 1, state: 'persisted-bar' },
            ],
          ],
        }),
      }
    );

    await userEvent.click(screen.getByRole('button', { name: 'Update bar' }));
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-bar', expect.objectContaining({ state: 'updated-bar' })],
      ['.::test-baz', expect.objectContaining({ state: 'default-baz' })],
    ]);

    rerender(<BasicTestComponent key="bar" label="bar" />);
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-bar', expect.objectContaining({ state: 'updated-bar' })],
    ]);

    // The entry is kept in memory, so a component that mounts later still loads it
    rerender(
      <>
        <BasicTestComponent key="foo" label="foo" />
        <BasicTestComponent key="bar" label="bar" />
      </>
    );
    expect(screen.getByText('undefined')).toBeInTheDocument();
  });

  it('should still detect duplicate hooks with undefined state', () => {
    function UndefinedComponent() {
      usePersistentState(undefined, { type: 'test-dup', version: 1 });
      return null;
    }
    TestUtils.disableConsoleOutput();
    expect(() =>
      render(
        <>
          <UndefinedComponent />
          <UndefinedComponent />
        </>,
        { wrapper: createWrapper({}) }
      )
    ).toThrow(/Detected multiple persistent states of type test-dup/);
  });

  it('should trigger onChange when a component unmounts', async () => {
    const mockOnChange = jest.fn();

    const { rerender } = render(FooBarBaz, {
      wrapper: createWrapper({ onChange: mockOnChange }),
    });

    await userEvent.click(screen.getByRole('button', { name: 'Update foo' }));

    rerender(
      <>
        <BasicTestComponent label="foo" />
        <span>FizzBuzz</span>
        <div>
          <BasicTestComponent label="baz" />
        </div>
      </>
    );

    expect(screen.queryByText('default-baz')).toBeInTheDocument();

    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'updated-foo' })],
      ['.::test-baz', expect.objectContaining({ state: 'default-baz' })],
    ]);
  });

  it('should collect all state even if a component is memoized', async () => {
    const mockOnChange = jest.fn();

    const MemoizedComponent = React.memo(BasicTestComponent);

    render(
      <>
        <MemoizedComponent label="foo" />
        <span>FizzBuzz</span>
        <BasicTestComponent label="bar" />
        <div>
          <BasicTestComponent label="baz" />
        </div>
      </>,
      {
        wrapper: createWrapper({ onChange: mockOnChange }),
      }
    );

    await userEvent.click(screen.getByRole('button', { name: 'Update bar' }));

    expect(mockOnChange).toHaveBeenCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'default-foo' })],
      ['.::test-bar', expect.objectContaining({ state: 'updated-bar' })],
      ['.::test-baz', expect.objectContaining({ state: 'default-baz' })],
    ]);
  });

  it('should behave as normal useState if no context', async () => {
    render(<FiberProvider>{FooBarBaz}</FiberProvider>);
    expect(screen.getByText('default-foo')).toBeInTheDocument();
    expect(screen.getByText('default-bar')).toBeInTheDocument();
    expect(screen.getByText('default-baz')).toBeInTheDocument();
    expect(screen.getByText('FizzBuzz')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Update bar' }));
    expect(screen.getByText('updated-bar')).toBeInTheDocument();
  });

  it('should handle a component that conditionally calls setState in its render function', () => {
    function ConditionalSetStateComponent() {
      const [state, setState] = usePersistentState('default', {
        type: 'test-foo',
        version: 1,
      });
      if (state === 'default') {
        setState('updated');
      }
      return <span>{state}</span>;
    }

    const mockOnChange = jest.fn();
    render(<ConditionalSetStateComponent />, {
      wrapper: createWrapper({ onChange: mockOnChange }),
    });

    expect(screen.getByText('updated')).toBeInTheDocument();
    expect(mockOnChange).toHaveBeenCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'updated' })],
    ]);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
  });

  it('should throw if multiple hooks register the same state type for the same panel', () => {
    TestUtils.disableConsoleOutput('error');

    expect(() =>
      render(
        <>
          <BasicTestComponent label="foo" type="foo" />
          <BasicTestComponent label="bar" type="foo" />
        </>,
        { wrapper: createWrapper({}) }
      )
    ).toThrow(/Detected multiple persistent states of type foo/);
  });

  it('should persist state on unmount with deleteOnUnmount false', async () => {
    const mockOnChange = jest.fn();

    const { rerender } = render(
      <>
        <BasicTestComponent label="foo" deleteOnUnmount={false} />
        <BasicTestComponent label="bar" />
      </>,
      {
        wrapper: createWrapper({ onChange: mockOnChange }),
      }
    );

    mockOnChange.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Update foo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Update bar' }));

    expect(mockOnChange).toHaveBeenCalledTimes(2);

    mockOnChange.mockClear();
    rerender(<div>Nothing</div>);
    expect(screen.getByText('Nothing')).toBeInTheDocument();
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'updated-foo' })],
    ]);
    expect(mockOnChange).toHaveBeenCalledTimes(1);

    mockOnChange.mockClear();
    rerender(
      <>
        <BasicTestComponent label="foo" deleteOnUnmount={false} />
        <BasicTestComponent label="bar" />
      </>
    );

    expect(screen.getByText('updated-foo')).toBeInTheDocument();
    expect(screen.getByText('default-bar')).toBeInTheDocument();
    expect(mockOnChange).toHaveBeenCalledTimes(2);
    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'updated-foo' })],
      ['.::test-bar', expect.objectContaining({ state: 'default-bar' })],
    ]);
  });
});

describe('usePersistentState keyRoot', () => {
  // Ids shaped like the ones dh.ui builds: a widget id, then each element's name and key
  const LAYOUT_PANEL_ID = 'J4eO1Betbowxi60qHm3QL';
  const DASHBOARD_ID =
    'yUfr5DyZnuqtNG9OOGzne/__main__.erd1_dashboard/deephaven.ui.components.Panel/deephaven.ui.components.Dashboard/deephaven.ui.components.Row/deephaven.ui.components.Column:0';
  const PANEL_ID = `${DASHBOARD_ID}/deephaven.ui.components.Stack/deephaven.ui.components.Panel:summary`;
  // Panel wrapped in a new row, e.g. after the script's layout changes
  const MOVED_PANEL_ID = `${DASHBOARD_ID}/deephaven.ui.components.Row:1/deephaven.ui.components.Stack/deephaven.ui.components.Panel:summary`;
  // Its key starts with the key of the panel above
  const SIBLING_PANEL_ID = `${DASHBOARD_ID}/deephaven.ui.components.Stack/deephaven.ui.components.Panel:summary-detail`;
  const TABLE_PATH =
    'deephaven.ui.components.Tabs/deephaven.ui.components.Tab:summary/deephaven.ui.elements.UITable:live-aggregations';

  function savedState(type: string, value: string): PersistentState {
    return { type, version: 1, state: value };
  }

  function renderWithKeyRoot({
    initialState = [],
    onChange = jest.fn(),
    keyRoot = PANEL_ID,
  }: {
    initialState?: [string, PersistentState][];
    onChange?: (state: [string, PersistentState][]) => void;
    keyRoot?: string;
  } = {}) {
    return render(
      <FiberProvider>
        <PanelIdContext.Provider value={LAYOUT_PANEL_ID}>
          <PersistentStateProvider
            initialState={initialState}
            onChange={onChange}
            keyRoot={keyRoot}
          >
            <BasicTestComponent label="root" __dhId={keyRoot} />
            <BasicTestComponent
              label="table"
              __dhId={`${keyRoot}/${TABLE_PATH}`}
            />
            <BasicTestComponent
              label="sibling"
              __dhId={`${SIBLING_PANEL_ID}/${TABLE_PATH}`}
            />
            <BasicTestComponent label="panel" />
          </PersistentStateProvider>
        </PanelIdContext.Provider>
      </FiberProvider>
    );
  }

  it('saves keys within the key root relative to it', async () => {
    const mockOnChange = jest.fn();
    renderWithKeyRoot({ onChange: mockOnChange });

    await userEvent.click(screen.getByRole('button', { name: 'Update table' }));

    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-root', expect.objectContaining({ state: 'default-root' })],
      [
        `./${TABLE_PATH}::test-table`,
        expect.objectContaining({ state: 'updated-table' }),
      ],
      [
        `${SIBLING_PANEL_ID}/${TABLE_PATH}::test-sibling`,
        expect.objectContaining({ state: 'default-sibling' }),
      ],
      [
        `${LAYOUT_PANEL_ID}::test-panel`,
        expect.objectContaining({ state: 'default-panel' }),
      ],
    ]);
  });

  it('loads both relative and absolute keys', () => {
    renderWithKeyRoot({
      initialState: [
        ['.::test-root', savedState('test-root', 'saved-root')],
        [
          `${PANEL_ID}/${TABLE_PATH}::test-table`,
          savedState('test-table', 'saved-table'),
        ],
        [
          `${SIBLING_PANEL_ID}/${TABLE_PATH}::test-sibling`,
          savedState('test-sibling', 'saved-sibling'),
        ],
      ],
    });

    expect(screen.getByText('saved-root')).toBeInTheDocument();
    expect(screen.getByText('saved-table')).toBeInTheDocument();
    expect(screen.getByText('saved-sibling')).toBeInTheDocument();
  });

  it('rewrites absolute keys in the relative form', () => {
    const mockOnChange = jest.fn();
    renderWithKeyRoot({
      initialState: [
        [
          `${PANEL_ID}/${TABLE_PATH}::test-table`,
          savedState('test-table', 'saved-table'),
        ],
      ],
      onChange: mockOnChange,
    });

    const keys = mockOnChange.mock.lastCall[0].map(([key]: [string]) => key);
    expect(keys).toContain(`./${TABLE_PATH}::test-table`);
    expect(keys).not.toContain(`${PANEL_ID}/${TABLE_PATH}::test-table`);
  });

  it('uses the later entry when both forms are saved', () => {
    // The order an older dh.ui leaves them in: it can't read the relative key, so it adds the full key after it
    renderWithKeyRoot({
      initialState: [
        [`./${TABLE_PATH}::test-table`, savedState('test-table', 'older')],
        [
          `${PANEL_ID}/${TABLE_PATH}::test-table`,
          savedState('test-table', 'newer'),
        ],
      ],
    });

    expect(screen.getByText('newer')).toBeInTheDocument();
  });

  it('saves one relative key when both forms are saved', () => {
    const mockOnChange = jest.fn();
    renderWithKeyRoot({
      initialState: [
        [`./${TABLE_PATH}::test-table`, savedState('test-table', 'older')],
        [
          `${PANEL_ID}/${TABLE_PATH}::test-table`,
          savedState('test-table', 'newer'),
        ],
      ],
      onChange: mockOnChange,
    });

    const tableEntries = mockOnChange.mock.lastCall[0].filter(
      ([key]: [string]) => key.endsWith('::test-table')
    );
    expect(tableEntries).toEqual([
      [
        `./${TABLE_PATH}::test-table`,
        expect.objectContaining({ state: 'newer' }),
      ],
    ]);
  });

  describe('when the panel moves to a new root', () => {
    it('loads relative keys under the new root', () => {
      renderWithKeyRoot({
        keyRoot: MOVED_PANEL_ID,
        initialState: [
          ['.::test-root', savedState('test-root', 'saved-root')],
          [
            `./${TABLE_PATH}::test-table`,
            savedState('test-table', 'saved-table'),
          ],
        ],
      });

      expect(screen.getByText('saved-root')).toBeInTheDocument();
      expect(screen.getByText('saved-table')).toBeInTheDocument();
    });

    it('saves state loaded with relative keys under the new root', () => {
      const mockOnChange = jest.fn();
      renderWithKeyRoot({
        keyRoot: MOVED_PANEL_ID,
        initialState: [
          [
            `./${TABLE_PATH}::test-table`,
            savedState('test-table', 'saved-table'),
          ],
        ],
        onChange: mockOnChange,
      });

      expect(mockOnChange).toHaveBeenLastCalledWith(
        expect.arrayContaining([
          [
            `./${TABLE_PATH}::test-table`,
            expect.objectContaining({ state: 'saved-table' }),
          ],
        ])
      );
    });

    it('does not load absolute keys saved under the old root', () => {
      const mockOnChange = jest.fn();
      const oldKey = `${PANEL_ID}/${TABLE_PATH}::test-table`;
      renderWithKeyRoot({
        keyRoot: MOVED_PANEL_ID,
        initialState: [[oldKey, savedState('test-table', 'saved-table')]],
        onChange: mockOnChange,
      });

      expect(screen.getByText('default-table')).toBeInTheDocument();
      // The old entry is still saved as it was
      expect(mockOnChange).toHaveBeenLastCalledWith(
        expect.arrayContaining([
          [oldKey, expect.objectContaining({ state: 'saved-table' })],
        ])
      );
    });
  });
});

describe('usePersistentState default key root', () => {
  function renderProvider({
    panelId,
    initialState = [],
    onChange = jest.fn(),
  }: {
    panelId: string | null;
    initialState?: [string, PersistentState][];
    onChange?: (state: [string, PersistentState][]) => void;
  }) {
    return render(
      <FiberProvider>
        <PanelIdContext.Provider value={panelId}>
          <PersistentStateProvider
            initialState={initialState}
            onChange={onChange}
          >
            <BasicTestComponent label="panel" />
            <BasicTestComponent label="child" __dhId="widget/ui.table" />
          </PersistentStateProvider>
        </PanelIdContext.Provider>
      </FiberProvider>
    );
  }

  it('saves keys relative to the enclosing panel id', () => {
    const mockOnChange = jest.fn();
    renderProvider({ panelId: 'widget', onChange: mockOnChange });

    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-panel', expect.objectContaining({ state: 'default-panel' })],
      [
        './ui.table::test-child',
        expect.objectContaining({ state: 'default-child' }),
      ],
    ]);
  });

  it('loads relative keys against the enclosing panel id', () => {
    renderProvider({
      panelId: 'widget',
      initialState: [
        [
          '.::test-panel',
          { type: 'test-panel', version: 1, state: 'saved-panel' },
        ],
        [
          './ui.table::test-child',
          { type: 'test-child', version: 1, state: 'saved-child' },
        ],
      ],
    });

    expect(screen.getByText('saved-panel')).toBeInTheDocument();
    expect(screen.getByText('saved-child')).toBeInTheDocument();
  });

  it('saves full keys outside a panel', () => {
    const mockOnChange = jest.fn();
    renderProvider({ panelId: null, onChange: mockOnChange });

    expect(mockOnChange).toHaveBeenLastCalledWith([
      [
        'widget/ui.table::test-child',
        expect.objectContaining({ state: 'default-child' }),
      ],
    ]);
  });

  it('logs and keeps relative keys it has no key root for', () => {
    const errorSpy = jest.spyOn(Log.module('PersistentStateContext'), 'error');
    const mockOnChange = jest.fn();
    const relativeEntry: [string, PersistentState] = [
      './other::test-other',
      { type: 'test-other', version: 1, state: 'saved-other' },
    ];
    renderProvider({
      panelId: null,
      initialState: [relativeEntry],
      onChange: mockOnChange,
    });

    expect(errorSpy).toHaveBeenCalled();
    expect(screen.getByText('default-child')).toBeInTheDocument();
    expect(mockOnChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([relativeEntry])
    );
    errorSpy.mockRestore();
  });
});

describe('usePersistentState filters', () => {
  function saved(label: string): [string, PersistentState] {
    return [
      `test-panel::test-${label}`,
      { type: `test-${label}`, version: 1, state: `saved-${label}` },
    ];
  }

  // The component version of usePersistentStateFilter, so these tests cover both
  const Filter = PersistentStateFilterView;

  const removeUnclaimed: PersistentStateFilter = (key, value, isClaimed) =>
    !isClaimed;

  /** Removes unclaimed entries while ready, and adds no filter otherwise */
  function UnclaimedEntryFilter({ ready }: { ready: boolean }) {
    return <Filter filter={ready ? removeUnclaimed : undefined} />;
  }

  function renderWithFilter({
    initialState,
    onChange,
    filter = <UnclaimedEntryFilter ready />,
    children = <BasicTestComponent label="foo" />,
  }: {
    initialState: [string, PersistentState][];
    onChange: (state: [string, PersistentState][]) => void;
    filter?: React.ReactNode;
    children?: React.ReactNode;
  }) {
    return render(
      <>
        {filter}
        {children}
      </>,
      { wrapper: createWrapper({ initialState, onChange }) }
    );
  }

  async function save() {
    await userEvent.click(screen.getByRole('button', { name: 'Update foo' }));
  }

  /** Gets the keys from the last onChange call */
  function lastWrittenKeys(onChange: jest.Mock): string[] {
    return (onChange.mock.calls.at(-1)[0] as [string, unknown][]).map(
      ([key]) => key
    );
  }

  it('writes unclaimed entries without a filter', async () => {
    const mockOnChange = jest.fn();
    render(<BasicTestComponent label="foo" />, {
      wrapper: createWrapper({
        initialState: [saved('old')],
        onChange: mockOnChange,
      }),
    });
    await save();

    expect(lastWrittenKeys(mockOnChange)).toEqual([
      '.::test-old',
      '.::test-foo',
    ]);
  });

  it('writes unclaimed entries while not ready', async () => {
    const mockOnChange = jest.fn();
    renderWithFilter({
      initialState: [saved('old')],
      onChange: mockOnChange,
      filter: <UnclaimedEntryFilter ready={false} />,
    });
    await save();

    expect(lastWrittenKeys(mockOnChange)).toEqual([
      '.::test-old',
      '.::test-foo',
    ]);
  });

  it('leaves out unclaimed entries while ready', async () => {
    const mockOnChange = jest.fn();
    renderWithFilter({
      initialState: [saved('old'), saved('foo')],
      onChange: mockOnChange,
    });
    expect(screen.getByText('saved-foo')).toBeInTheDocument();
    await save();

    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'updated-foo' })],
    ]);
  });

  it('restores a left out entry to a component that mounts later in the session', async () => {
    const mockOnChange = jest.fn();
    const { rerender } = renderWithFilter({
      initialState: [saved('bar')],
      onChange: mockOnChange,
    });
    await save();
    expect(lastWrittenKeys(mockOnChange)).toEqual(['.::test-foo']);

    rerender(
      <>
        <UnclaimedEntryFilter ready />
        <BasicTestComponent label="foo" />
        <BasicTestComponent label="bar" />
      </>
    );
    expect(screen.getByText('saved-bar')).toBeInTheDocument();
    expect(lastWrittenKeys(mockOnChange)).toEqual([
      '.::test-bar',
      '.::test-foo',
    ]);
  });

  it('keeps a claimed deleteOnUnmount false entry after it unmounts', async () => {
    const mockOnChange = jest.fn();
    const { rerender } = renderWithFilter({
      initialState: [saved('bar')],
      onChange: mockOnChange,
      children: (
        <>
          <BasicTestComponent label="foo" />
          <BasicTestComponent label="bar" deleteOnUnmount={false} />
        </>
      ),
    });

    rerender(
      <>
        <UnclaimedEntryFilter ready />
        <BasicTestComponent label="foo" />
      </>
    );
    await save();

    expect(lastWrittenKeys(mockOnChange)).toEqual([
      '.::test-bar',
      '.::test-foo',
    ]);
  });

  it('applies every filter', async () => {
    const mockOnChange = jest.fn();
    const isBar: PersistentStateFilter = (key, value) =>
      value.type === 'test-bar';
    const isBaz: PersistentStateFilter = key => key.endsWith('::test-baz');
    render(
      <>
        <Filter filter={isBar} />
        <Filter filter={isBaz} />
        <BasicTestComponent label="foo" />
        <BasicTestComponent label="bar" />
        <BasicTestComponent label="baz" />
      </>,
      { wrapper: createWrapper({ onChange: mockOnChange }) }
    );
    await save();

    expect(lastWrittenKeys(mockOnChange)).toEqual(['.::test-foo']);
  });

  it('passes the full key, the entry, and whether it is claimed', () => {
    const filter = jest.fn<boolean, Parameters<PersistentStateFilter>>(
      () => false
    );
    renderWithFilter({
      initialState: [saved('old')],
      onChange: jest.fn(),
      filter: <Filter filter={filter} />,
    });

    expect(filter).toHaveBeenCalledWith(
      'test-panel::test-old',
      saved('old')[1],
      false
    );
    expect(filter).toHaveBeenCalledWith(
      'test-panel::test-foo',
      expect.objectContaining({ state: 'default-foo' }),
      true
    );
  });

  it('writes when a filter is added', () => {
    const mockOnChange = jest.fn();
    const { rerender } = renderWithFilter({
      initialState: [saved('old')],
      onChange: mockOnChange,
      filter: <UnclaimedEntryFilter ready={false} />,
    });
    mockOnChange.mockClear();

    rerender(
      <>
        <UnclaimedEntryFilter ready />
        <BasicTestComponent label="foo" />
      </>
    );

    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(lastWrittenKeys(mockOnChange)).toEqual(['.::test-foo']);
  });

  it('keeps filtering when another registration of the same filter is removed', async () => {
    const mockOnChange = jest.fn();
    function Content({ showFirst }: { showFirst: boolean }) {
      return (
        <>
          {showFirst && <UnclaimedEntryFilter ready />}
          <UnclaimedEntryFilter ready />
          <BasicTestComponent label="foo" />
        </>
      );
    }
    const { rerender } = render(<Content showFirst />, {
      wrapper: createWrapper({
        initialState: [saved('old')],
        onChange: mockOnChange,
      }),
    });

    rerender(<Content showFirst={false} />);
    await save();

    expect(lastWrittenKeys(mockOnChange)).toEqual(['.::test-foo']);
  });

  it('does not write legacy state before its content loads', () => {
    const mockOnChange = jest.fn();
    // Legacy state is only moved into the provider when components request it
    render(<UnclaimedEntryFilter ready={false} />, {
      wrapper: function Wrapper({ children }: { children: React.ReactNode }) {
        return (
          <FiberProvider>
            <PanelIdContext.Provider value="test-panel">
              <PersistentStateProvider
                initialState={[saved('foo')[1]]}
                onChange={mockOnChange}
              >
                {children}
              </PersistentStateProvider>
            </PanelIdContext.Provider>
          </FiberProvider>
        );
      },
    });

    expect(mockOnChange).not.toHaveBeenCalled();
  });
});

describe('usePersistentState migrations', () => {
  test('should migrate state when version changes', () => {
    const mockOnChange = jest.fn();

    const initialState = [
      [
        'test-panel::test-foo',
        {
          type: 'test-foo',
          version: 1,
          state: 'v1',
        },
      ],
    ] satisfies [string, PersistentState][];

    const migrations = [
      {
        from: 1,
        migrate: () => 'v2',
      },
    ];

    render(
      <BasicTestComponent label="foo" version={2} migrations={migrations} />,
      {
        wrapper: createWrapper({ initialState, onChange: mockOnChange }),
      }
    );

    expect(screen.getByText('v2')).toBeInTheDocument();
    expect(mockOnChange).toHaveBeenCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'v2' })],
    ]);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
  });

  test('should migrate state when version changes multiple versions', () => {
    const mockOnChange = jest.fn();

    const initialState = [
      [
        '.::test-foo',
        {
          type: 'test-foo',
          version: 1,
          state: 'v1',
        },
      ],
    ] satisfies [string, PersistentState][];

    const migrations = [
      {
        from: 1,
        migrate: () => 'v2',
      },
      {
        from: 2,
        migrate: () => 'v3',
      },
    ];

    render(
      <BasicTestComponent label="foo" version={3} migrations={migrations} />,
      {
        wrapper: createWrapper({ initialState, onChange: mockOnChange }),
      }
    );

    expect(screen.getByText('v3')).toBeInTheDocument();
    expect(mockOnChange).toHaveBeenCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'v3' })],
    ]);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
  });

  test('should throw an error if migration is not found', () => {
    TestUtils.disableConsoleOutput('error');
    const mockOnChange = jest.fn();
    const initialState = [
      [
        '.::test-foo',
        {
          type: 'test-foo',
          version: 1,
          state: 'v1',
        },
      ],
    ] satisfies [string, PersistentState][];

    const migrations = [
      {
        from: 1,
        migrate: () => 'v2',
      },
    ];

    expect(() =>
      render(
        <BasicTestComponent label="foo" version={3} migrations={migrations} />,
        {
          wrapper: createWrapper({ initialState, onChange: mockOnChange }),
        }
      )
    ).toThrow(/No migration found/);

    expect(mockOnChange).not.toHaveBeenCalled();
  });

  test('should throw an error if multiple migrations from one version are found', () => {
    TestUtils.disableConsoleOutput('error');
    const mockOnChange = jest.fn();
    const initialState = [
      [
        '.::test-foo',
        {
          type: 'test-foo',
          version: 1,
          state: 'v1',
        },
      ],
    ] satisfies [string, PersistentState][];

    const migrations = [
      {
        from: 1,
        migrate: () => 'v2',
      },
      {
        from: 1,
        migrate: () => 'v3',
      },
    ];

    expect(() =>
      render(
        <BasicTestComponent label="foo" version={2} migrations={migrations} />,
        {
          wrapper: createWrapper({ initialState, onChange: mockOnChange }),
        }
      )
    ).toThrow(/Multiple migrations/);

    expect(mockOnChange).not.toHaveBeenCalled();
  });

  test('should throw an error if the migration function throws', () => {
    TestUtils.disableConsoleOutput('error');
    const mockOnChange = jest.fn();
    const initialState = [
      [
        '.::test-foo',
        {
          type: 'test-foo',
          version: 1,
          state: 'v1',
        },
      ],
    ] satisfies [string, PersistentState][];

    const migrations = [
      {
        from: 1,
        migrate: () => {
          throw new Error('Migration error');
        },
      },
    ];

    expect(() =>
      render(
        <BasicTestComponent label="foo" version={2} migrations={migrations} />,
        {
          wrapper: createWrapper({ initialState, onChange: mockOnChange }),
        }
      )
    ).toThrow(/Error migrating persisted state/);

    expect(mockOnChange).not.toHaveBeenCalled();
  });

  test('should throw if the persisted version is greater than the hook', () => {
    TestUtils.disableConsoleOutput('error');
    const mockOnChange = jest.fn();
    const initialState = [
      [
        '.::test-foo',
        {
          type: 'test-foo',
          version: 2,
          state: 'v2',
        },
      ],
    ] satisfies [string, PersistentState][];

    expect(() =>
      render(<BasicTestComponent label="foo" version={1} />, {
        wrapper: createWrapper({ initialState, onChange: mockOnChange }),
      })
    ).toThrow(/newer version/);

    expect(mockOnChange).not.toHaveBeenCalled();
  });

  test('migrates from render-order based initial state to map-based', () => {
    const mockOnChange = jest.fn();

    // Intentional cast so we can enforce all other tests use the new format
    const initialState = [
      { type: 'test-foo', version: 1, state: 'persisted-foo' },
      { type: 'test-bar', version: 1, state: 'persisted-bar' },
    ] as unknown as [string, PersistentState][];

    render(FooBarBaz, {
      wrapper: createWrapper({ initialState, onChange: mockOnChange }),
    });

    expect(screen.getByText('persisted-foo')).toBeInTheDocument();
    expect(screen.getByText('persisted-bar')).toBeInTheDocument();
    expect(screen.getByText('default-baz')).toBeInTheDocument();

    expect(mockOnChange).toHaveBeenLastCalledWith([
      ['.::test-foo', expect.objectContaining({ state: 'persisted-foo' })],
      ['.::test-bar', expect.objectContaining({ state: 'persisted-bar' })],
      ['.::test-baz', expect.objectContaining({ state: 'default-baz' })],
    ]);
  });

  test.each([false, true])(
    'does not consume the next legacy entry when a component remounts (deleteOnUnmount: %s)',
    deleteOnUnmount => {
      const initialState = [
        { type: 'test-foo', version: 1, state: undefined },
        { type: 'test-bar', version: 1, state: 'persisted-bar' },
      ] as unknown as [string, PersistentState][];

      const { rerender } = render(
        <BasicTestComponent label="foo" deleteOnUnmount={deleteOnUnmount} />,
        { wrapper: createWrapper({ initialState }) }
      );
      rerender(<div />);
      rerender(
        <>
          <BasicTestComponent label="foo" deleteOnUnmount={deleteOnUnmount} />
          <BasicTestComponent label="bar" />
        </>
      );

      // With deleteOnUnmount: false, foo keeps its undefined state for the session
      expect(
        screen.getByText(deleteOnUnmount ? 'default-foo' : 'undefined')
      ).toBeInTheDocument();
      expect(screen.getAllByText('persisted-bar')).toHaveLength(1);
    }
  );
});
