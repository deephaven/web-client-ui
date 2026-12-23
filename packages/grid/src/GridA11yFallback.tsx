import React, { useEffect, useMemo, useState } from 'react';
import { type GridRenderState } from './GridRendererTypes';
import {
  createGridA11ySnapshot,
  formatGridA11yRect,
  GRID_A11Y_ATTRIBUTES,
  type GridA11ySnapshot,
} from './GridA11yUtils';

/** Called with the state the grid just drew */
export type GridDrawListener = (renderState: GridRenderState) => void;

export type GridA11yFallbackProps = {
  /** Listen for the grid drawing its canvas. Returns a function to stop listening */
  registerDrawListener: (listener: GridDrawListener) => () => void;
};

/** Fills columns with no group at a depth, so the groups line up with the columns they span */
function GroupGapCell({ span }: { span: number }): JSX.Element {
  // Has no content to label, it only keeps the table columns aligned
  // eslint-disable-next-line jsx-a11y/control-has-associated-label
  return <td colSpan={span} />;
}

/**
 * The fallback content of the grid canvas. Never painted, but assistive
 * technology and browser automation read it in place of the pixels.
 *
 * Everything here describes the most recent draw, so it only updates when the
 * grid draws. Describing the contents walks every visible cell, which is far
 * too expensive to do on every frame for a grid nobody is inspecting, so the
 * snapshot is toggled on and off by a button and only tracks the viewport while
 * it is on.
 *
 * The snapshot is a plain table rather than divs with ARIA roles, as fallback
 * content is never laid out and native table semantics come with the column
 * associations for free. It is a `table` and not a `grid` because `grid`
 * promises the cell by cell keyboard navigation that only the canvas
 * implements.
 */
export function GridA11yFallback({
  registerDrawListener,
}: GridA11yFallbackProps): JSX.Element {
  const [showSnapshot, setShowSnapshot] = useState(false);
  const [snapshot, setSnapshot] = useState<GridA11ySnapshot | null>(null);

  // Only follow the grid while the snapshot is shown, so a grid nobody is
  // inspecting does no extra work per draw
  useEffect(() => {
    if (!showSnapshot) {
      setSnapshot(null);
      return undefined;
    }
    // Describe the draw while it is current. The model is mutable, so by the
    // time React renders it may no longer match the metrics that were drawn
    return registerDrawListener(({ model, metrics, selection }) => {
      setSnapshot(createGridA11ySnapshot(model, metrics, selection));
    });
  }, [registerDrawListener, showSnapshot]);

  // Group cells span whole snapshot columns, so look up where each column sits
  // in the header row to fill the gaps between groups
  const columnPositions = useMemo(
    () =>
      new Map(snapshot?.columns.map(({ column }, index) => [column, index])),
    [snapshot]
  );

  return (
    <>
      {/* Kept out of the tab order so sighted keyboard users are not sent to an element they cannot see */}
      <button
        type="button"
        tabIndex={-1}
        aria-pressed={showSnapshot}
        onClick={event => {
          // The button sits inside the canvas, so the click would otherwise
          // reach the grid's mouse handlers and move focus to the canvas
          event.stopPropagation();
          setShowSnapshot(prevShowSnapshot => !prevShowSnapshot);
        }}
        {...{ [GRID_A11Y_ATTRIBUTES.describe]: '' }}
      >
        {showSnapshot ? 'Hide the grid contents' : 'Describe the grid contents'}
      </button>
      {snapshot != null && (
        <div {...{ [GRID_A11Y_ATTRIBUTES.snapshot]: '' }}>
          <p role="status">{snapshot.description}</p>
          <table
            aria-rowcount={snapshot.rowCount + snapshot.headerRowCount}
            aria-colcount={snapshot.columnCount}
          >
            <thead>
              {/* ARIA indexes are one based, and header rows are numbered top to bottom */}
              {snapshot.columnGroups.map(({ depth, groups }) => {
                const cells: JSX.Element[] = [];
                let position = 0;
                groups.forEach(({ startColumn, span, text, rect }) => {
                  const start = columnPositions.get(startColumn) ?? position;
                  if (start > position) {
                    cells.push(
                      <GroupGapCell
                        key={`gap-${position}`}
                        span={start - position}
                      />
                    );
                  }
                  cells.push(
                    <th
                      key={startColumn}
                      scope="col"
                      colSpan={span}
                      aria-colindex={startColumn + 1}
                      {...{
                        [GRID_A11Y_ATTRIBUTES.column]: startColumn,
                        [GRID_A11Y_ATTRIBUTES.headerGroup]: text,
                        [GRID_A11Y_ATTRIBUTES.depth]: depth,
                        [GRID_A11Y_ATTRIBUTES.rect]: formatGridA11yRect(rect),
                      }}
                    >
                      {text}
                    </th>
                  );
                  position = start + span;
                });
                if (position < snapshot.columns.length) {
                  cells.push(
                    <GroupGapCell
                      key={`gap-${position}`}
                      span={snapshot.columns.length - position}
                    />
                  );
                }
                return (
                  <tr
                    key={depth}
                    aria-rowindex={snapshot.headerRowCount - depth}
                  >
                    {cells}
                  </tr>
                );
              })}
              <tr aria-rowindex={snapshot.headerRowCount}>
                {snapshot.columns.map(({ column, text, rect }) => (
                  <th
                    key={column}
                    scope="col"
                    aria-colindex={column + 1}
                    {...{
                      [GRID_A11Y_ATTRIBUTES.column]: column,
                      [GRID_A11Y_ATTRIBUTES.header]: text,
                      [GRID_A11Y_ATTRIBUTES.depth]: 0,
                      [GRID_A11Y_ATTRIBUTES.rect]: formatGridA11yRect(rect),
                    }}
                  >
                    {text}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Body rows are numbered after all of the header rows */}
              {snapshot.rows.map(({ row, cells }) => (
                <tr key={row} aria-rowindex={row + snapshot.headerRowCount + 1}>
                  {cells.map(({ column, text, rect, isSelected, isCursor }) => (
                    <td
                      key={column}
                      aria-colindex={column + 1}
                      {...{
                        [GRID_A11Y_ATTRIBUTES.column]: column,
                        [GRID_A11Y_ATTRIBUTES.row]: row,
                        [GRID_A11Y_ATTRIBUTES.selected]: isSelected
                          ? ''
                          : undefined,
                        [GRID_A11Y_ATTRIBUTES.cursor]: isCursor
                          ? ''
                          : undefined,
                        [GRID_A11Y_ATTRIBUTES.rect]: formatGridA11yRect(rect),
                      }}
                    >
                      {text}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default GridA11yFallback;
