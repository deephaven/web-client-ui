import { getTotalsRows } from './TotalsLayout';
import AggregationOperation from './sidebar/aggregations/AggregationOperation';

const { SUM, AVG, MIN, MAX, COUNT } = AggregationOperation;

function getGroupedRows(
  operationMap: Record<string, AggregationOperation[]>,
  operationOrder: AggregationOperation[]
): Record<string, AggregationOperation>[] {
  return getTotalsRows({
    operationMap,
    operationOrder,
    layout: 'inline-grouped',
  }).map(row =>
    Object.fromEntries(
      [...row.operations].map(([name, [operation]]) => [name, operation])
    )
  );
}

describe('inline-grouped layout', () => {
  it('keeps each operation in one row', () => {
    expect(
      getGroupedRows(
        {
          a: [SUM, AVG],
          b: [SUM],
          c: [SUM],
          d: [AVG],
          e: [AVG],
          f: [MAX],
        },
        [SUM, AVG, MAX]
      )
    ).toEqual([
      { a: SUM, b: SUM, c: SUM, f: MAX },
      { a: AVG, d: AVG, e: AVG },
    ]);
  });

  it('uses one row per operation on the busiest column', () => {
    expect(
      getGroupedRows({ a: [SUM, AVG, MIN], b: [MIN] }, [SUM, AVG, MIN])
    ).toHaveLength(3);
    expect(getGroupedRows({ a: [SUM], b: [AVG] }, [SUM, AVG])).toEqual([
      { a: SUM, b: AVG },
    ]);
  });

  it('finds an arrangement that taking the top free row would miss', () => {
    // Putting MIN in the top row beside SUM leaves no whole row for COUNT
    const rows = getGroupedRows(
      { a: [SUM, AVG], b: [MIN, COUNT], c: [AVG, COUNT] },
      [SUM, MIN, AVG, COUNT]
    );
    expect(rows).toEqual([
      { a: SUM, b: COUNT, c: COUNT },
      { a: AVG, b: MIN, c: AVG },
    ]);
  });

  it('splits an operation when no arrangement keeps them all whole', () => {
    // Each pair of operations shares a column, so they need three rows to stay whole
    const rows = getGroupedRows(
      { a: [SUM, AVG], b: [AVG, MIN], c: [SUM, MIN] },
      [SUM, AVG, MIN]
    );
    expect(rows).toHaveLength(2);
    expect(
      ['a', 'b', 'c'].map(name => rows.map(row => row[name]).sort())
    ).toEqual([
      [AVG, SUM],
      [AVG, MIN],
      [MIN, SUM],
    ]);
  });
});
