import { EMPTY_ARRAY, EMPTY_MAP } from '@deephaven/utils';
import {
  type CommitGestureOptions,
  type GestureExtendOptions,
  GridRange,
  type GridRangeIndex,
  type ModelIndex,
  type SELECTION_DIRECTION,
  type Selection,
  type VisibleIndex,
  computeGestureExtend,
  cursorLandingCellForRanges,
  nextCursorInRanges,
  withCommittedCursor,
} from '@deephaven/grid';
import type IrisGridModel from './IrisGridModel';
import type { KeyedGridModel } from './KeyedGridModel';

export type GetKeyedModel = () => IrisGridModel & KeyedGridModel;

/**
 * Serializes key-column values to a stable string for use as a Map/Set key.
 * JSON.stringify encodes NaN, Infinity, and -Infinity as null, so we
 * substitute sentinel strings to preserve their distinct identities.
 */
export function serializeKeyValues(values: readonly unknown[]): string {
  return JSON.stringify(values, (_key, value) => {
    if (typeof value === 'number') {
      if (Number.isNaN(value)) return '__NaN__';
      if (value === Infinity) return '__Infinity__';
      if (value === -Infinity) return '__-Infinity__';
    }
    return value;
  });
}

/**
 * True when every key value of a row has loaded. The model reads `undefined`
 * for a row that has not loaded and `null` for a null value, but both
 * serialize to the same key.
 */
function isLoaded(data: { values: readonly unknown[] }): boolean {
  return !data.values.includes(undefined);
}

/**
 * Configuration for a `KeyedSelection`. `getModel` is required; every
 * other field defaults to an "empty" value (`null`, an empty set/map, or
 * `false` where appropriate).
 */
export type KeyedSelectionOptions = {
  /**
   * Deferred lookup for the current `KeyedGridModel`. Passed as a closure
   * (not a direct reference) so this Selection always reads the model
   * currently on `Grid.props.model` — surviving prop swaps without holding
   * a stale reference.
   */
  getModel: GetKeyedModel;
  /**
   * Serialized keys that identify the committed selection. Interpreted as
   * an inclusion set by default; as an exclusion set when
   * `invertedSelection` is true.
   */
  selectedKeys?: ReadonlySet<string>;
  /**
   * Ranges from the in-progress mouse gesture. Cleared on commit; used to
   * render an overlay before the gesture settles.
   */
  overlayRanges?: readonly GridRange[];
  /**
   * When true, `selectedKeys` is an exclusion set: all rows are selected
   * EXCEPT those in the set.
   */
  invertedSelection?: boolean;
  /**
   * Raw key-column values for each committed key; used for server-side
   * filter construction (e.g. `buildKeyFilter`).
   */
  selectedKeyValues?: ReadonlyMap<string, readonly unknown[]>;
  /**
   * When non-null, limits snapshot results to this many rows via the
   * viewport subscription.
   */
  maxRows?: number | null;
  /**
   * Ranges whose key values are being resolved asynchronously by
   * `IrisGrid.resolveKeyedSelection`. Empty array means no resolution is in progress.
   */
  pendingRanges?: readonly GridRange[];
  /**
   * Serialized key of the shift-click / drag anchor. Lets `getGestureAnchor`
   * find where the anchor row moved to after a tick, so shift-click extends
   * from the row the user actually clicked, not from a stale row index.
   */
  anchorKey?: string | null;
  /** Anchor row at click time. Fallback when the anchor key is out of viewport. */
  anchorRow?: GridRangeIndex;
  /** Serialized key of the row the cursor was set on; null when the cursor is unset. */
  cursorKey?: string | null;
  /** Row hint for the cursor; used when `cursorKey` is not in the current viewport. */
  cursorRowHint?: VisibleIndex | null;
  /** Cursor column; not key-tracked because columns do not drift with row ticks. */
  cursorColumn?: VisibleIndex | null;
  /** Serialized key of the row the shift/drag endpoint was set on; null when unset. */
  selectionEndKey?: string | null;
  /** Row hint for the endpoint; used when `selectionEndKey` is not in the current viewport. */
  selectionEndRowHint?: VisibleIndex | null;
  /** Endpoint column; not key-tracked because columns do not drift with row ticks. */
  selectionEndColumn?: VisibleIndex | null;
};

/**
 * Immutable `Selection` for keyed tables: identifies rows by their
 * serialized key-column values rather than raw row indices, so the
 * selection survives ticks that shuffle row positions.
 *
 * Rows sharing the same key highlight together (see `isRowSelected`).
 * When `invertedSelection` is true, `selectedKeys` is treated as an
 * exclusion set (all rows selected except those keys).
 */
export class KeyedSelection implements Selection {
  static empty(getModel: GetKeyedModel): KeyedSelection {
    return new KeyedSelection({ getModel });
  }

  private readonly getModel: GetKeyedModel;

  readonly selectedKeys: ReadonlySet<string>;

  private readonly overlayRanges: readonly GridRange[];

  readonly invertedSelection: boolean;

  readonly selectedKeyValues: ReadonlyMap<string, readonly unknown[]>;

  readonly maxRows: number | null;

  readonly pendingRanges: readonly GridRange[];

  private readonly anchorKey: string | null;

  private readonly anchorRow: GridRangeIndex;

  private readonly cursorKey: string | null;

  private readonly cursorRowHint: VisibleIndex | null;

  readonly cursorColumn: VisibleIndex | null;

  private readonly selectionEndKey: string | null;

  private readonly selectionEndRowHint: VisibleIndex | null;

  readonly selectionEndColumn: VisibleIndex | null;

  /** Keys derived from the current overlay range's viewport-visible rows. */
  private readonly gestureKeys: ReadonlySet<string>;

  constructor(options: KeyedSelectionOptions) {
    this.getModel = options.getModel;
    this.selectedKeys = options.selectedKeys ?? new Set();
    this.overlayRanges = options.overlayRanges ?? EMPTY_ARRAY;
    this.invertedSelection = options.invertedSelection ?? false;
    this.selectedKeyValues = options.selectedKeyValues ?? EMPTY_MAP;
    this.maxRows = options.maxRows ?? null;
    this.pendingRanges = options.pendingRanges ?? EMPTY_ARRAY;
    this.anchorKey = options.anchorKey ?? null;
    this.anchorRow = options.anchorRow ?? null;
    this.cursorKey = options.cursorKey ?? null;
    this.cursorRowHint = options.cursorRowHint ?? null;
    this.cursorColumn = options.cursorColumn ?? null;
    this.selectionEndKey = options.selectionEndKey ?? null;
    this.selectionEndRowHint = options.selectionEndRowHint ?? null;
    this.selectionEndColumn = options.selectionEndColumn ?? null;

    // Enumerate only viewport-visible rows so gesture key lookup stays O(1)
    // and construction is O(viewport) regardless of total table size.
    if (this.overlayRanges.length === 0) {
      this.gestureKeys = new Set();
    } else {
      const model = this.getModel();
      const viewTop = model.viewport?.top ?? 0;
      const viewBottom = model.viewport?.bottom ?? 0;
      const keys = new Set<string>();
      for (let i = 0; i < this.overlayRanges.length; i += 1) {
        const { startRow, endRow } = this.overlayRanges[i];
        if (startRow == null) continue; // eslint-disable-line no-continue
        const last = endRow ?? startRow;
        const clampedStart = Math.max(startRow, viewTop);
        const clampedEnd = Math.min(last, viewBottom);
        for (let r = clampedStart; r <= clampedEnd; r += 1) {
          const data = this.getRowKeyData(r);
          if (data != null && isLoaded(data)) keys.add(data.key);
        }
      }
      this.gestureKeys = keys;
    }
  }

  /**
   * Returns a copy of this selection with the given fields overridden.
   * Unspecified fields carry through; pass `null` (or an empty
   * set/map/false) to explicitly clear a field.
   */
  private copyWith(overrides: Partial<KeyedSelectionOptions>): KeyedSelection {
    return new KeyedSelection({
      getModel: this.getModel,
      selectedKeys: this.selectedKeys,
      overlayRanges: this.overlayRanges,
      invertedSelection: this.invertedSelection,
      selectedKeyValues: this.selectedKeyValues,
      maxRows: this.maxRows,
      pendingRanges: this.pendingRanges,
      anchorKey: this.anchorKey,
      anchorRow: this.anchorRow,
      cursorKey: this.cursorKey,
      cursorRowHint: this.cursorRowHint,
      cursorColumn: this.cursorColumn,
      selectionEndKey: this.selectionEndKey,
      selectionEndRowHint: this.selectionEndRowHint,
      selectionEndColumn: this.selectionEndColumn,
      ...overrides,
    });
  }

  /**
   * Returns both the serialized key and the raw values for a visible row, or
   * `null` when the row is not keyable (e.g. totals / aggregation floating
   * rows whose column values are aggregates, not real row keys).
   */
  private getRowKeyData(row: VisibleIndex): {
    key: string;
    values: readonly unknown[];
  } | null {
    const model = this.getModel();
    if (model.isKeyableRow(row) !== true) return null;
    const values = model.selectionKeyColumnIndices.map((col: ModelIndex) =>
      model.valueForCell(col, row)
    );
    return { key: serializeKeyValues(values), values };
  }

  /**
   * Returns the key used to follow a row as it moves, or `null` to fall back
   * to its row hint until the row loads.
   */
  private getTrackingKey(row: GridRangeIndex): string | null {
    if (row == null) return null;
    const data = this.getRowKeyData(row);
    if (data == null || !isLoaded(data)) return null;
    return data.key;
  }

  /**
   * Reads the key of every keyable row in the ranges, or returns `null` when a
   * row has not loaded and the keys need to be fetched instead.
   */
  private readLoadedKeys(
    ranges: readonly GridRange[]
  ): Map<string, readonly unknown[]> | null {
    const { viewport } = this.getModel();
    const top = viewport?.top ?? 0;
    const bottom = viewport?.bottom ?? 0;
    // The model loads a page either side of the viewport, and the viewport
    // can move before its data arrives, so each row is checked. Rows further
    // out have not loaded, which keeps a large range from being scanned.
    const page = bottom - top + 1;
    for (let i = 0; i < ranges.length; i += 1) {
      const { startRow, endRow } = ranges[i];
      if (
        startRow != null &&
        (Math.min(startRow, endRow ?? startRow) < top - page ||
          Math.max(startRow, endRow ?? startRow) > bottom + page)
      ) {
        return null;
      }
    }
    const keyValues = new Map<string, readonly unknown[]>();
    for (let i = 0; i < ranges.length; i += 1) {
      const { startRow, endRow } = ranges[i];
      if (startRow == null) continue; // eslint-disable-line no-continue
      const rEnd = endRow ?? startRow;
      const high = Math.max(startRow, rEnd);
      for (let r = Math.min(startRow, rEnd); r <= high; r += 1) {
        const data = this.getRowKeyData(r);
        if (data != null) {
          if (!isLoaded(data)) return null;
          keyValues.set(data.key, data.values);
        }
      }
    }
    return keyValues;
  }

  isEmpty(): boolean {
    // Inverted selection means all rows are selected — never empty.
    if (this.invertedSelection) return false;
    // Pending resolution means a selection is in progress — not empty.
    if (this.pendingRanges.length > 0) return false;
    return this.selectedKeys.size === 0 && this.gestureKeys.size === 0;
  }

  describe(): string {
    if (this.pendingRanges.length > 0) return 'Selection loading.';
    // Non-unique key columns can map one key to many rows; report the
    // truthful count (keys) rather than lying about row counts.
    const unit = this.getModel().hasUniqueSelectionKeys ? 'row' : 'key';
    const n = this.selectedKeys.size;
    if (this.invertedSelection) {
      if (n === 0) return 'Everything selected.';
      return unit === 'row'
        ? `All rows except ${n} selected.`
        : `All rows except ${n} ${n === 1 ? 'key' : 'keys'} selected.`;
    }
    if (n === 0) return 'No selection.';
    if (n === 1) return unit === 'row' ? '1 row selected.' : '1 key selected.';
    return unit === 'row' ? `${n} rows selected.` : `${n} keys selected.`;
  }

  // Keyed selection is always full-row; column is irrelevant
  isCellSelected(_column: VisibleIndex, row: VisibleIndex): boolean {
    return this.isRowSelected(row);
  }

  isRowSelected(row: VisibleIndex): boolean {
    const data = this.getRowKeyData(row);
    if (data == null) return false;
    const { key } = data;
    // A row that has not loaded reads as a null key, so it does not match a
    // selected key and is not excluded from select all. The load check comes
    // last so rendering only pays for it on rows whose key matches.
    if (this.invertedSelection) {
      return !this.selectedKeys.has(key) || !isLoaded(data);
    }
    // Include gesture preview keys so key-siblings highlight on mousedown without waiting for commit.
    return (
      (this.selectedKeys.has(key) || this.gestureKeys.has(key)) &&
      isLoaded(data)
    );
  }

  // Only fully selected when the inversion covers every row (i.e. select-all).
  isColumnSelected(_column: VisibleIndex): boolean {
    return this.invertedSelection && this.selectedKeys.size === 0;
  }

  getNextCursorInDirection(
    current: { row: GridRangeIndex; column: GridRangeIndex },
    direction: SELECTION_DIRECTION
  ): { row: GridRangeIndex; column: GridRangeIndex } | null {
    const { columnCount, rowCount } = this.getModel();
    return nextCursorInRanges(this.overlayRanges, current, direction, {
      columnCount,
      rowCount,
    });
  }

  private getCursorLandingCell(): {
    row: GridRangeIndex;
    column: GridRangeIndex;
  } | null {
    const { columnCount, rowCount } = this.getModel();
    return cursorLandingCellForRanges(this.overlayRanges, {
      columnCount,
      rowCount,
    });
  }

  /**
   * Landing cell for a commit that waits for its keys. Pending rows do not read
   * as selected, so keep the requested cell when it is in one of them.
   */
  private getPendingLandingCell(
    cursor: CommitGestureOptions['cursor']
  ): { row: GridRangeIndex; column: GridRangeIndex } | null {
    if (
      cursor?.row != null &&
      cursor.column != null &&
      GridRange.containsCell(this.overlayRanges, cursor.column, cursor.row)
    ) {
      return cursor;
    }
    return this.getCursorLandingCell();
  }

  // Cursor / endpoint tracking. Rows are stored as `(key, rowHint)` pairs so
  // ticks that shuffle row indices resolve to the live row via
  // `findKeyInViewport`; columns don't drift and are kept as raw indices.
  withCursor(
    row: VisibleIndex | null,
    column: VisibleIndex | null
  ): KeyedSelection {
    if (row === this.cursorRow && column === this.cursorColumn) return this;
    const nextKey = this.getTrackingKey(row);
    return this.copyWith({
      cursorKey: nextKey,
      cursorRowHint: row,
      cursorColumn: column,
    });
  }

  withSelectionEnd(
    row: VisibleIndex | null,
    column: VisibleIndex | null
  ): KeyedSelection {
    if (row === this.selectionEndRow && column === this.selectionEndColumn) {
      return this;
    }
    const nextKey = this.getTrackingKey(row);
    return this.copyWith({
      selectionEndKey: nextKey,
      selectionEndRowHint: row,
      selectionEndColumn: column,
    });
  }

  /**
   * Replaces the transient overlay ranges (mid-gesture preview) with the
   * given ranges. Preserves the gesture anchor so mid-drag range updates
   * don't clobber the shift-click origin.
   *
   * When `isReplacing` is true the caller intends the overlay to replace
   * the current committed selection (drag / shift+click); previously
   * committed keys are dropped so the commit uses the overlay as a fresh
   * selection. Otherwise the committed keys are kept, letting a subsequent
   * `commitGesture` fold the overlay into the existing set.
   */
  private withMouseGestureRanges(
    ranges: readonly GridRange[],
    isReplacing = false
  ): KeyedSelection {
    if (isReplacing) {
      return this.copyWith({
        selectedKeys: new Set(),
        overlayRanges: ranges,
        invertedSelection: false,
        selectedKeyValues: EMPTY_MAP,
        pendingRanges: EMPTY_ARRAY,
      });
    }
    return this.copyWith({
      overlayRanges: ranges,
      pendingRanges: EMPTY_ARRAY,
    });
  }

  /**
   * Sets the gesture anchor (extend-from position for shift-click and
   * keyboard extend) to the row's key. Passing `null` clears the anchor.
   */
  private withGestureAnchor(row: GridRangeIndex): KeyedSelection {
    const nextKey = this.getTrackingKey(row);
    if (nextKey === this.anchorKey && row === this.anchorRow) return this;
    return this.copyWith({ anchorKey: nextKey, anchorRow: row });
  }

  /**
   * The current `{row, column}` of the gesture anchor, or `null` if none is
   * set. Because `KeyedSelection` tracks the anchor by serialized key, the
   * anchor's visible row may drift as the viewport scrolls. Resolves the
   * key against the current viewport when possible; falls back to the
   * click-time row hint (`anchorRow`) when the key has scrolled out. Returns
   * `null` only when neither is set.
   */
  private getGestureAnchor(): {
    row: GridRangeIndex;
    column: GridRangeIndex;
  } | null {
    if (this.anchorKey == null && this.anchorRow == null) return null;
    if (this.anchorKey != null) {
      const viewportRow = this.findKeyInViewport(
        this.anchorKey,
        this.anchorRow
      );
      if (viewportRow != null) return { row: viewportRow, column: null };
    }
    // Anchor key is not in the viewport; fall back to the click-time row hint.
    return { row: this.anchorRow, column: null };
  }

  /**
   * Returns the visible row of `key`, or `null` if it's not in the viewport.
   * When multiple rows share the key (non-unique key columns), prefers the one
   * closest to `hint` so we track the row the caller last saw the key at.
   */
  private findKeyInViewport(
    key: string,
    hint: VisibleIndex | null
  ): VisibleIndex | null {
    const model = this.getModel();
    const viewTop = model.viewport?.top ?? 0;
    const viewBottom = model.viewport?.bottom ?? 0;
    let best: VisibleIndex | null = null;
    let bestDist = Infinity;
    for (let r = viewTop; r <= viewBottom; r += 1) {
      const data = this.getRowKeyData(r);
      // eslint-disable-next-line no-continue
      if (data == null || data.key !== key || !isLoaded(data)) continue;
      if (hint == null) return r;
      const dist = Math.abs(r - hint);
      if (dist < bestDist) {
        best = r;
        bestDist = dist;
      }
    }
    return best;
  }

  get cursorRow(): VisibleIndex | null {
    if (this.cursorKey == null) return this.cursorRowHint;
    return (
      this.findKeyInViewport(this.cursorKey, this.cursorRowHint) ??
      this.cursorRowHint
    );
  }

  get selectionEndRow(): VisibleIndex | null {
    if (this.selectionEndKey == null) return this.selectionEndRowHint;
    return (
      this.findKeyInViewport(this.selectionEndKey, this.selectionEndRowHint) ??
      this.selectionEndRowHint
    );
  }

  withGestureExtend(
    cursor: { row: GridRangeIndex; column: GridRangeIndex },
    opts: GestureExtendOptions
  ): KeyedSelection {
    const { newRanges, isReplacing, trimBefore, resetAnchor } =
      computeGestureExtend(
        this.overlayRanges,
        this.getGestureAnchor(),
        cursor,
        opts
      );
    const base = trimBefore ? this.trimmed() : this;
    let result = base.withMouseGestureRanges(newRanges, isReplacing);
    if (resetAnchor) {
      // Keyed selection is row based, so column is not used in the anchor.
      result = result.withGestureAnchor(cursor.row);
    }
    return result;
  }

  commitGesture(
    lastCommitted: Selection,
    opts: CommitGestureOptions
  ): KeyedSelection {
    if (this.overlayRanges.length === 0) return this;

    if (opts.settle === false) {
      // Mouse-down: keep overlayRanges pending. The overlay-to-committed
      // merge (add / toggle-off / consolidation) runs on mouse-up so a drag
      // can grow the overlay without prematurely folding it into selectedKeys.
      // A row that has not loaded does not read as selected, so keep the
      // requested cell when it is one.
      const target = opts.cursor?.row != null ? opts.cursor.row : null;
      const targetData = target != null ? this.getRowKeyData(target) : null;
      return withCommittedCursor(
        this,
        targetData != null && !isLoaded(targetData)
          ? this.getPendingLandingCell(opts.cursor)
          : this.getCursorLandingCell(),
        opts
      );
    }

    // Scan ranges for the first row and total row count
    let first: VisibleIndex | null = null;
    let rowCount = 0;
    for (let i = 0; i < this.overlayRanges.length; i += 1) {
      const { startRow, endRow } = this.overlayRanges[i];
      if (startRow == null) continue; // eslint-disable-line no-continue
      const rEnd = endRow ?? startRow;
      if (first === null) first = startRow;
      rowCount += rEnd - startRow + 1;
    }
    if (first === null || rowCount === 0) return this;

    const next = new Set(this.selectedKeys);

    if (this.selectedKeys.size > 0 || this.invertedSelection) {
      // Ctrl+click / ctrl+drag path: clearSelectedRanges was not called, so
      // selectedKeys still holds the previous committed keys. Toggle off when
      // every row in the overlay was already committed (single-row ctrl+click
      // on a selected row, or ctrl+drag over an all-selected range); otherwise
      // add all rows to the selection without unioning them off.
      let shouldToggle = true;
      for (let i = 0; i < this.overlayRanges.length && shouldToggle; i += 1) {
        const { startRow, endRow } = this.overlayRanges[i];
        if (startRow == null) continue; // eslint-disable-line no-continue
        const rEnd = endRow ?? startRow;
        for (let r = startRow; r <= rEnd; r += 1) {
          if (!lastCommitted.isRowSelected(r)) {
            shouldToggle = false;
            break;
          }
        }
      }

      const added =
        !shouldToggle && !this.invertedSelection
          ? this.readLoadedKeys(this.overlayRanges)
          : undefined;
      if (added === null) {
        // Adding rows that have not loaded should defer to async resolution
        // while preserving the already-committed keys.
        return withCommittedCursor(
          this.copyWith({
            overlayRanges: EMPTY_ARRAY,
            pendingRanges: this.overlayRanges,
          }),
          this.getPendingLandingCell(opts.cursor),
          opts
        );
      }
      const nextKeyValues = new Map(this.selectedKeyValues);
      if (added !== undefined) {
        added.forEach((values, k) => {
          next.add(k);
          nextKeyValues.set(k, values);
        });
      } else {
        // Resolution only adds keys, so toggling off and select all exclusions
        // leave rows that have not loaded as they are.
        for (let i = 0; i < this.overlayRanges.length; i += 1) {
          const { startRow, endRow } = this.overlayRanges[i];
          if (startRow == null) continue; // eslint-disable-line no-continue
          const rEnd = endRow ?? startRow;
          for (let r = startRow; r <= rEnd; r += 1) {
            const data = this.getRowKeyData(r);
            if (data == null || !isLoaded(data)) continue; // eslint-disable-line no-continue
            const { key: k, values } = data;
            // Toggling off excludes the rows from select all or removes them,
            // and adding to select all removes their exclusions.
            if (shouldToggle && this.invertedSelection) {
              next.add(k);
              nextKeyValues.set(k, values);
            } else {
              next.delete(k);
              nextKeyValues.delete(k);
            }
          }
        }
      }
      return withCommittedCursor(
        this.copyWith({
          selectedKeys: next,
          overlayRanges: EMPTY_ARRAY,
          selectedKeyValues: nextKeyValues,
          pendingRanges: EMPTY_ARRAY,
        }),
        this.getCursorLandingCell(),
        opts
      );
    }

    // Regular click path: clearSelectedRanges emptied selectedKeys first.
    // Multi-row shift selections may span rows that have not loaded, where
    // valueForCell returns undefined. Defer those to async resolution in IrisGrid.
    if (rowCount > 1) {
      // Fast path: entire range is loaded, so we can enumerate keys
      // synchronously and skip the async fetch race entirely.
      const nextKeyValues = this.readLoadedKeys(this.overlayRanges);
      if (nextKeyValues != null) {
        return withCommittedCursor(
          this.copyWith({
            selectedKeys: new Set(nextKeyValues.keys()),
            overlayRanges: EMPTY_ARRAY,
            invertedSelection: false,
            selectedKeyValues: nextKeyValues,
            pendingRanges: EMPTY_ARRAY,
          }),
          this.getCursorLandingCell(),
          opts
        );
      }

      // Slow path: same async-fetch mechanism as `withCommittedRanges`.
      // `IrisGrid.resolveKeyedSelection` fetches keys for the overlay ranges;
      // rows that scroll away during the fetch are dropped from the result.
      return withCommittedCursor(
        this.copyWith({
          selectedKeys: new Set(),
          invertedSelection: false,
          selectedKeyValues: EMPTY_MAP,
          pendingRanges: this.overlayRanges,
        }),
        this.getPendingLandingCell(opts.cursor),
        opts
      );
    }

    // Single-row path (rowCount === 1): first is the only row.
    const row = first;
    const data = this.getRowKeyData(row);
    if (data == null) {
      // Row is not keyable (totals / aggregation row); commit clears the
      // overlay without touching the keyed set.
      return withCommittedCursor(
        this.copyWith({ overlayRanges: EMPTY_ARRAY }),
        this.getCursorLandingCell(),
        opts
      );
    }
    if (!isLoaded(data)) {
      // Keyboard navigation such as Ctrl+End can land on a row that has not
      // loaded. Defer to async resolution.
      return withCommittedCursor(
        this.copyWith({
          overlayRanges: EMPTY_ARRAY,
          pendingRanges: this.overlayRanges,
        }),
        this.getPendingLandingCell(opts.cursor),
        opts
      );
    }
    const { key: k, values } = data;
    const nextKeyValues = new Map(this.selectedKeyValues);
    // Deselect only when the clicked row was the entire previous committed selection.
    const wasEntireSelection =
      opts.allowDeselect !== false &&
      lastCommitted instanceof KeyedSelection &&
      !lastCommitted.invertedSelection &&
      lastCommitted.selectedKeys.size === 1 &&
      lastCommitted.selectedKeys.has(k);
    if (wasEntireSelection) {
      next.delete(k);
      nextKeyValues.delete(k);
    } else {
      next.add(k);
      nextKeyValues.set(k, values);
    }
    return withCommittedCursor(
      this.copyWith({
        selectedKeys: next,
        overlayRanges: EMPTY_ARRAY,
        invertedSelection: false,
        selectedKeyValues: nextKeyValues,
        pendingRanges: EMPTY_ARRAY,
      }),
      this.getCursorLandingCell(),
      opts
    );
  }

  clear(): KeyedSelection {
    // Fresh empty carrying cursor forward (Escape semantics). Endpoint is
    // transient gesture state and drops as part of the reset.
    return KeyedSelection.empty(this.getModel).copyWith({
      cursorKey: this.cursorKey,
      cursorRowHint: this.cursorRowHint,
      cursorColumn: this.cursorColumn,
    });
  }

  // Shift+click needs a clean slate so the range replaces rather than extends the old keys.
  // Anchor is preserved so shift+click's extend reads it after the trim.
  trimmed(): KeyedSelection {
    return this.copyWith({
      selectedKeys: new Set(),
      overlayRanges: EMPTY_ARRAY,
      invertedSelection: false,
      selectedKeyValues: EMPTY_MAP,
      maxRows: null,
      pendingRanges: EMPTY_ARRAY,
    });
  }

  // Always returns non-inverted; switching to a new selection exits inverted mode.
  withCommittedRanges(
    ranges: readonly GridRange[],
    anchor?: { row: GridRangeIndex; column: GridRangeIndex }
  ): KeyedSelection {
    const result = this.installCommittedRanges(ranges);
    if (anchor === undefined) return result;
    // Keyed selection is row based, so column is not used in the anchor.
    return result.withGestureAnchor(anchor.row);
  }

  private installCommittedRanges(ranges: readonly GridRange[]): KeyedSelection {
    // Fields threaded through every fresh install so cursor / endpoint state
    // survive programmatic range replacement (matches Escape semantics).
    const carry = {
      cursorKey: this.cursorKey,
      cursorRowHint: this.cursorRowHint,
      cursorColumn: this.cursorColumn,
      selectionEndKey: this.selectionEndKey,
      selectionEndRowHint: this.selectionEndRowHint,
      selectionEndColumn: this.selectionEndColumn,
    };
    // Replacement semantics: discard previous selection and select exactly these rows.
    if (ranges.length === 0) {
      return new KeyedSelection({ getModel: this.getModel, ...carry });
    }

    // Fast path: every range is loaded, so valueForCell answers
    // synchronously with real values. Ranges may arrive out of order or
    // non-contiguous (e.g. plugin-driven programmatic selection).
    const keyValues = this.readLoadedKeys(ranges);
    if (keyValues != null) {
      return new KeyedSelection({
        getModel: this.getModel,
        selectedKeys: new Set(keyValues.keys()),
        selectedKeyValues: keyValues,
        ...carry,
      });
    }

    // Slow path: any row that has not loaded would resolve to a phantom
    // all-null key via undefined valueForCell reads. Defer to async key fetch;
    // IrisGrid's onSelectionChange handler picks up pendingRanges.
    return new KeyedSelection({
      getModel: this.getModel,
      pendingRanges: ranges,
      ...carry,
    });
  }

  // Sets invertedSelection=true with an empty exclusion set (all rows selected).
  selectAll(): KeyedSelection {
    // Fresh inverted-all carrying cursor forward.
    return KeyedSelection.empty(this.getModel).copyWith({
      invertedSelection: true,
      cursorKey: this.cursorKey,
      cursorRowHint: this.cursorRowHint,
      cursorColumn: this.cursorColumn,
    });
  }

  truncate(maxRows: number): KeyedSelection {
    if (maxRows === this.maxRows) return this;
    return this.copyWith({ maxRows });
  }

  /**
   * Builds a fully-resolved selection from async-fetched key values merged with the current selection, clearing pendingRanges.
   */
  resolve(keyValues: ReadonlyMap<string, readonly unknown[]>): KeyedSelection {
    const mergedKeys = new Set(this.selectedKeys);
    const mergedKeyValues = new Map(this.selectedKeyValues);
    keyValues.forEach((values, key) => {
      mergedKeys.add(key);
      mergedKeyValues.set(key, values);
    });

    // Rows tracked before they loaded only have a row hint. Give them a key so
    // they keep following the selected rows when the table reorders. The
    // fetch returns keys without rows, so a single pending row takes the one
    // key fetched. Other rows take their loaded key only when it was fetched,
    // since the table can tick between the fetch and the viewport data.
    let singleRow: VisibleIndex | null = null;
    let singleRowKey: string | null = null;
    if (this.pendingRanges.length === 1 && keyValues.size === 1) {
      const { startRow, endRow } = this.pendingRanges[0];
      if (startRow != null && (endRow ?? startRow) === startRow) {
        singleRow = startRow;
        [singleRowKey] = keyValues.keys();
      }
    }
    const resolveTrackingKey = (
      key: string | null,
      row: GridRangeIndex
    ): string | null => {
      if (key != null || row == null) return key;
      if (row === singleRow) return singleRowKey;
      const rowKey = this.getTrackingKey(row);
      return rowKey != null && keyValues.has(rowKey) ? rowKey : null;
    };

    return this.copyWith({
      cursorKey: resolveTrackingKey(this.cursorKey, this.cursorRowHint),
      selectionEndKey: resolveTrackingKey(
        this.selectionEndKey,
        this.selectionEndRowHint
      ),
      anchorKey: resolveTrackingKey(this.anchorKey, this.anchorRow),
      selectedKeys: mergedKeys,
      overlayRanges: EMPTY_ARRAY,
      invertedSelection: false,
      selectedKeyValues: mergedKeyValues,
      maxRows: null,
      pendingRanges: EMPTY_ARRAY,
    });
  }

  /**
   * Returns the exact committed row count when each key maps to one row,
   * or null when the count is unknown (non-unique keys or pending resolution).
   * For inverted selections the count is approximate on ticking tables.
   */
  getUniqueRowCount(): number | null {
    if (
      this.pendingRanges.length > 0 ||
      !this.getModel().hasUniqueSelectionKeys
    ) {
      return null;
    }
    if (this.invertedSelection) {
      return this.getModel().rowCount - this.selectedKeys.size;
    }
    return this.selectedKeys.size;
  }

  /** Returns a new selection with the given row's key toggled. */
  withToggledRow(row: VisibleIndex): KeyedSelection {
    const data = this.getRowKeyData(row);
    if (data == null || !isLoaded(data)) return this;
    const { key, values } = data;
    const next = new Set(this.selectedKeys);
    const nextKeyValues = new Map(this.selectedKeyValues);
    if (next.has(key)) {
      next.delete(key);
      nextKeyValues.delete(key);
    } else {
      next.add(key);
      nextKeyValues.set(key, values);
    }
    return this.copyWith({
      selectedKeys: next,
      overlayRanges: EMPTY_ARRAY,
      selectedKeyValues: nextKeyValues,
      pendingRanges: EMPTY_ARRAY,
    });
  }
}

export default KeyedSelection;
