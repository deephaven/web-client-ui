import React from 'react';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import {
  type CommandHistoryStorage,
  type CommandHistoryTable,
} from '@deephaven/console';
import type { Container, EventEmitter } from '@deephaven/golden-layout';
import type { dh } from '@deephaven/jsapi-types';
import { type SessionWrapper } from '@deephaven/jsapi-utils';
import { type RootState } from '@deephaven/redux';
import { TestUtils } from '@deephaven/test-utils';
import CommandHistoryPanel from './CommandHistoryPanel';

jest.mock('@deephaven/console', () => {
  const { forwardRef } = jest.requireActual('react');
  return {
    ...(jest.requireActual('@deephaven/console') as Record<string, unknown>),
    CommandHistory: forwardRef(
      ({ table }: { table: { name: string } }, _ref: unknown) => (
        <div>{table.name}</div>
      )
    ),
  };
});

const DASHBOARD_ID = 'mock-dashboard-id';

function makeTable(name: string): CommandHistoryTable {
  return { name, close: jest.fn() } as unknown as CommandHistoryTable;
}

function makeStorage(table: CommandHistoryTable): CommandHistoryStorage {
  return TestUtils.createMockProxy<CommandHistoryStorage>({
    getTable: jest.fn(() => Promise.resolve(table)),
  });
}

function makeStore({
  commandHistoryStorage,
  sessionWrapper,
}: {
  commandHistoryStorage: CommandHistoryStorage;
  sessionWrapper?: SessionWrapper;
}) {
  const state = {
    dashboardData: { [DASHBOARD_ID]: { sessionWrapper } },
    storage: { commandHistoryStorage },
  } as unknown as RootState;
  return {
    dispatch: jest.fn(),
    getState: () => state,
    subscribe: jest.fn(() => jest.fn()),
  };
}

function makeSessionWrapper(): SessionWrapper {
  return {
    session: TestUtils.createMockProxy<dh.IdeSession>(),
    config: { type: 'python', id: 'mock-session-id' },
  } as unknown as SessionWrapper;
}

function renderPanel(
  store: ReturnType<typeof makeStore>,
  commandHistoryStorage?: CommandHistoryStorage
) {
  const glContainer = TestUtils.createMockProxy<Container>({ tab: undefined });
  const glEventHub = TestUtils.createMockProxy<EventEmitter>();
  const renderElement = (storage?: CommandHistoryStorage) => (
    <Provider store={store as never}>
      <CommandHistoryPanel
        glContainer={glContainer}
        glEventHub={glEventHub}
        localDashboardId={DASHBOARD_ID}
        commandHistoryStorage={storage}
      />
    </Provider>
  );
  const result = render(renderElement(commandHistoryStorage));
  return {
    ...result,
    setStorage: (storage: CommandHistoryStorage) =>
      result.rerender(renderElement(storage)),
  };
}

it('loads the table from the commandHistoryStorage prop instead of redux', async () => {
  const reduxStorage = makeStorage(makeTable('redux-table'));
  const propStorage = makeStorage(makeTable('prop-table'));
  const store = makeStore({
    commandHistoryStorage: reduxStorage,
    sessionWrapper: makeSessionWrapper(),
  });

  renderPanel(store, propStorage);

  expect(await screen.findByText('prop-table')).toBeInTheDocument();
  expect(propStorage.getTable).toHaveBeenCalledWith(
    'python',
    'mock-session-id',
    expect.any(Number)
  );
  expect(reduxStorage.getTable).not.toHaveBeenCalled();
});

it('reloads the table when the commandHistoryStorage prop changes', async () => {
  const firstTable = makeTable('first-table');
  const firstStorage = makeStorage(firstTable);
  const secondStorage = makeStorage(makeTable('second-table'));
  const store = makeStore({
    commandHistoryStorage: makeStorage(makeTable('redux-table')),
    sessionWrapper: makeSessionWrapper(),
  });

  const { setStorage } = renderPanel(store, firstStorage);
  expect(await screen.findByText('first-table')).toBeInTheDocument();

  setStorage(secondStorage);

  expect(await screen.findByText('second-table')).toBeInTheDocument();
  expect(screen.queryByText('first-table')).not.toBeInTheDocument();
  expect(firstTable.close).toHaveBeenCalled();
});

it('does not load a table when the storage changes without a session', () => {
  const store = makeStore({
    commandHistoryStorage: makeStorage(makeTable('redux-table')),
  });
  const secondStorage = makeStorage(makeTable('second-table'));

  const { setStorage } = renderPanel(store, makeStorage(makeTable('first')));
  setStorage(secondStorage);

  expect(secondStorage.getTable).not.toHaveBeenCalled();
  expect(
    screen.getByText('Waiting for console connection')
  ).toBeInTheDocument();
});
