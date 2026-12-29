import React from 'react';
import { render, type RenderResult, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { dh as DhType } from '@deephaven/jsapi-types';
import Aggregations, {
  type Aggregation,
  type AggregationSettings,
} from './Aggregations';
import AggregationOperation from './AggregationOperation';
import { SELECTABLE_OPTIONS } from './AggregationUtils';

function makeAggregation({
  operation = AggregationOperation.SUM,
  selected = [],
  invert = true,
} = {}): Aggregation {
  return { operation, selected, invert };
}

const MOCK_DH = {
  AggregationOperation: {
    SUM: 'SUM',
    ABS_SUM: 'ABS_SUM',
    MIN: 'MIN',
    MAX: 'MAX',
    VAR: 'VAR',
    AVG: 'AVG',
    MEDIAN: 'MEDIAN',
    STD: 'STD',
    FIRST: 'FIRST',
    LAST: 'LAST',
    COUNT_DISTINCT: 'COUNT_DISTINCT',
    DISTINCT: 'DISTINCT',
    COUNT: 'COUNT',
    UNIQUE: 'UNIQUE',
  },
} as unknown as typeof DhType;

function mountAggregations({
  settings = {
    aggregations: [] as Aggregation[],
    showOnTop: false,
  } as AggregationSettings,
  onChange = jest.fn(),
  onEdit = jest.fn(),
  isRollup = false,
} = {}): RenderResult {
  return render(
    <Aggregations
      settings={settings}
      onChange={onChange}
      onEdit={onEdit}
      isRollup={isRollup}
      dh={MOCK_DH}
    />
  );
}

it('shows all operations in select when no aggregations selected yet', () => {
  mountAggregations();

  expect(screen.getByText('Sum')).toBeInTheDocument();
  expect(screen.getByText('AbsSum')).toBeInTheDocument();
  expect(screen.getByText('Min')).toBeInTheDocument();
  expect(screen.getByText('Max')).toBeInTheDocument();
  expect(screen.getByText('Avg')).toBeInTheDocument();
  expect(screen.getByText('Median')).toBeInTheDocument();
  expect(screen.getByText('Std')).toBeInTheDocument();
  expect(screen.getByText('First')).toBeInTheDocument();
  expect(screen.getByText('Last')).toBeInTheDocument();
  expect(screen.getByText('CountDistinct')).toBeInTheDocument();
  expect(screen.getByText('Distinct')).toBeInTheDocument();
  expect(screen.getByText('Count')).toBeInTheDocument();
  expect(screen.getByText('Unique')).toBeInTheDocument();
  expect(screen.getAllByRole('option').length).toBe(SELECTABLE_OPTIONS.length);
});

it('adds an aggregation when clicking the add button', async () => {
  const user = userEvent.setup();
  const onChange = jest.fn();
  mountAggregations({ onChange });

  await user.click(
    screen.getByText('Add Aggregation').closest('button') as HTMLElement
  );

  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({
      aggregations: expect.arrayContaining([
        expect.objectContaining({ operation: SELECTABLE_OPTIONS[0] }),
      ]),
    }),
    expect.arrayContaining([SELECTABLE_OPTIONS[0]]),
    expect.arrayContaining([])
  );
});

it('deletes an aggregation when clicking the trash can', async () => {
  const user = userEvent.setup();
  const aggregations = [
    makeAggregation({ operation: AggregationOperation.SUM }),
  ];
  const onChange = jest.fn();
  mountAggregations({
    settings: { aggregations, showOnTop: false },
    onChange,
  });

  const buttons = screen.getAllByRole('button');
  await user.click(buttons[buttons.length - 1]);

  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({ aggregations: [], showOnTop: false }),
    expect.arrayContaining([]),
    expect.arrayContaining([AggregationOperation.SUM])
  );
});

it('triggers an edit when pen is pressed', async () => {
  const user = userEvent.setup();
  const aggregations = [
    makeAggregation({ operation: AggregationOperation.MIN }),
    makeAggregation({ operation: AggregationOperation.SUM }),
  ];
  const onEdit = jest.fn();
  mountAggregations({
    settings: { aggregations, showOnTop: false },
    onEdit,
  });

  const buttons = screen.getAllByRole('button');
  await user.click(buttons[buttons.length - 2]);

  expect(onEdit).toHaveBeenCalledWith(aggregations[1]);
});

it('only lists items without aggregations in the dropdown', () => {
  const expectedOptions = SELECTABLE_OPTIONS.filter(
    (operation, i) => i % 2 === 0
  );
  const aggregations = SELECTABLE_OPTIONS.filter(
    operation => expectedOptions.indexOf(operation) < 0
  ).map(operation => makeAggregation({ operation }));
  mountAggregations({
    settings: { aggregations, showOnTop: false },
  });

  expect(screen.getByText('Sum')).toBeInTheDocument();
  expect(screen.getByText('Min')).toBeInTheDocument();
  expect(screen.getByText('Avg')).toBeInTheDocument();
  expect(screen.getByText('First')).toBeInTheDocument();
  expect(screen.getByText('CountDistinct')).toBeInTheDocument();
  expect(screen.getByText('Count')).toBeInTheDocument();
  expect(screen.getAllByRole('option').length).toBe(expectedOptions.length);
});

it('hides the select view when all aggregations are selected', () => {
  const aggregations = SELECTABLE_OPTIONS.map(operation =>
    makeAggregation({ operation })
  );
  mountAggregations({
    settings: { aggregations, showOnTop: false },
  });

  expect(screen.queryAllByRole('option').length).toBe(0);
});

describe('compact totals controls', () => {
  const aggregations = [
    makeAggregation({ operation: AggregationOperation.SUM }),
  ];

  it('starts with compact rows off and the labels hidden', () => {
    mountAggregations({ settings: { aggregations, showOnTop: false } });

    expect(
      screen.getByRole('checkbox', { name: 'Compact rows' })
    ).not.toBeChecked();
    expect(screen.queryByRole('radio', { name: 'Names' })).toBeNull();
  });

  it('turns on compact rows and keeps the other settings', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    mountAggregations({
      settings: { aggregations, showOnTop: true },
      onChange,
    });

    await user.click(screen.getByRole('checkbox', { name: 'Compact rows' }));

    expect(onChange).toHaveBeenCalledWith(
      { aggregations, showOnTop: true, compactLayout: true },
      [],
      []
    );
  });

  it.each([
    ['Symbols', 'symbol'],
    ['Hidden', 'none'],
  ])('selects the %s label style', async (name, labelStyle) => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const settings = { aggregations, showOnTop: false, compactLayout: true };
    mountAggregations({ settings, onChange });
    expect(screen.getByRole('radio', { name: 'Names' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name }));

    expect(onChange).toHaveBeenCalledWith({ ...settings, labelStyle }, [], []);
  });

  it('hides the compact rows controls for rollups', () => {
    mountAggregations({
      settings: { aggregations, showOnTop: false, compactLayout: true },
      isRollup: true,
    });

    expect(screen.queryByRole('checkbox', { name: 'Compact rows' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Names' })).toBeNull();
  });
});
