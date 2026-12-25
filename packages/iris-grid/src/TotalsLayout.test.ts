import AggregationOperation from './sidebar/aggregations/AggregationOperation';
import { SELECTABLE_OPTIONS } from './sidebar/aggregations/AggregationUtils';
import { getCompactTotalsRows, getTotalsLabels } from './TotalsLayout';

const {
  ABS_SUM,
  AVG,
  COUNT,
  COUNT_DISTINCT,
  DISTINCT,
  FIRST,
  LAST,
  MAX,
  MEDIAN,
  MIN,
  SKIP,
  STD,
  SUM,
  UNIQUE,
  VAR,
} = AggregationOperation;

function toObjects(
  rows: ReturnType<typeof getCompactTotalsRows>
): Record<string, AggregationOperation>[] {
  return rows.map(row => Object.fromEntries(row));
}

describe('getCompactTotalsRows', () => {
  it('returns no rows without operations', () => {
    expect(getCompactTotalsRows({}, [])).toEqual([]);
  });

  it('puts different operations in the same row', () => {
    expect(
      toObjects(
        getCompactTotalsRows({ A: [SUM], B: [AVG], C: [MAX] }, [SUM, AVG, MAX])
      )
    ).toEqual([{ A: SUM, B: AVG, C: MAX }]);
  });

  it('keeps an operation in one row and leaves free cells blank', () => {
    expect(
      toObjects(
        getCompactTotalsRows({ A: [SUM], B: [SUM, AVG], C: [AVG] }, [SUM, AVG])
      )
    ).toEqual([
      { A: SUM, B: SUM },
      { B: AVG, C: AVG },
    ]);
  });

  it('puts earlier operations in higher rows', () => {
    expect(
      toObjects(getCompactTotalsRows({ A: [SUM, AVG] }, [AVG, SUM]))
    ).toEqual([{ A: AVG }, { A: SUM }]);
  });

  it('moves an earlier operation down when that keeps every operation in one row', () => {
    // Taking the highest free row for each operation would split MAX
    expect(
      toObjects(
        getCompactTotalsRows({ A: [MIN, AVG], B: [SUM, MAX], C: [AVG, MAX] }, [
          MIN,
          SUM,
          AVG,
          MAX,
        ])
      )
    ).toEqual([
      { A: MIN, B: MAX, C: MAX },
      { A: AVG, B: SUM, C: AVG },
    ]);
  });

  it('finds an arrangement with many independent operations without splitting', () => {
    const independent = [
      MIN,
      MAX,
      VAR,
      AVG,
      MEDIAN,
      STD,
      FIRST,
      LAST,
      COUNT_DISTINCT,
    ];
    const independentColumns = Object.fromEntries(
      independent.map(operation => [`${operation}Column`, [operation]])
    );
    const rows = toObjects(
      getCompactTotalsRows(
        {
          A: [SUM, DISTINCT, COUNT],
          B: [DISTINCT, COUNT, UNIQUE],
          C: [ABS_SUM, UNIQUE],
          ...independentColumns,
        },
        SELECTABLE_OPTIONS
      )
    );
    expect(rows).toEqual([
      {
        A: SUM,
        B: UNIQUE,
        C: UNIQUE,
        ...Object.fromEntries(
          independent.map(operation => [`${operation}Column`, operation])
        ),
      },
      { A: DISTINCT, B: DISTINCT, C: ABS_SUM },
      { A: COUNT, B: COUNT },
    ]);
  });

  it('splits an operation across rows when no arrangement keeps it in one row', () => {
    expect(
      toObjects(
        getCompactTotalsRows(
          { A: [SUM, COUNT], B: [SUM, AVG], C: [AVG, COUNT] },
          [SUM, AVG, COUNT]
        )
      )
    ).toEqual([
      { A: SUM, B: SUM, C: COUNT },
      { A: COUNT, B: AVG, C: AVG },
    ]);
  });
});

describe('getTotalsLabels', () => {
  it('falls back from the full name to the symbol', () => {
    expect(getTotalsLabels(SUM, 'full')).toEqual([SUM, 'Σ']);
    expect(getTotalsLabels(MEDIAN)).toEqual([MEDIAN, 'M']);
  });

  it('uses only the symbol', () => {
    expect(getTotalsLabels(SUM, 'symbol')).toEqual(['Σ']);
  });

  it('has no labels when hidden', () => {
    expect(getTotalsLabels(SUM, 'none')).toEqual([]);
  });

  it('uses the name for an operation without a symbol', () => {
    expect(getTotalsLabels(SKIP, 'symbol')).toEqual([SKIP]);
    expect(getTotalsLabels(SKIP, 'full')).toEqual([SKIP]);
  });
});
