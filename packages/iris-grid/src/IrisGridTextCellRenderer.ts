/* eslint-disable class-methods-use-this */
import {
  type BoxCoordinates,
  type Coordinate,
  getOrThrow,
  type GridFont,
  type GridMetrics,
  GridUtils,
  type TokenBox,
  TextCellRenderer,
  type VisibleIndex,
} from '@deephaven/grid';
import { TableUtils } from '@deephaven/jsapi-utils';
import { type IrisGridRenderState } from './IrisGridRenderer';
import IrisGridCellRendererUtils from './IrisGridCellRendererUtils';
import type { IrisGridThemeType } from './IrisGridTheme';

/** Where the label and value of a labelled totals cell go */
export type TotalsCellLayout = {
  /** The label to draw */
  label: string;

  /** The x coordinate of the left of the label */
  labelX: number;

  /** The y coordinate of the middle of the cell */
  y: number;

  /** The full text of the value */
  text: string;

  /** The value truncated to the room beside the label */
  truncatedText: string;

  /** The alignment of the value in the room beside the label */
  textAlign: CanvasTextAlign;

  /** The x coordinate of the left of the room beside the label */
  textLeft: number;

  /** The width of the room beside the label */
  textWidth: number;

  /** The font of the value */
  font: GridFont;
};

class IrisGridTextCellRenderer extends TextCellRenderer {
  drawCellContent(
    context: CanvasRenderingContext2D,
    state: IrisGridRenderState,
    column: VisibleIndex,
    row: VisibleIndex
  ): void {
    const { metrics, model } = state;
    const modelColumn = metrics.modelColumns.get(column);
    if (modelColumn === undefined) {
      return;
    }
    const modelRow = getOrThrow(metrics.modelRows, row);
    const totalsLabels = model.totalsLabelsForCell(modelColumn, modelRow);
    if (totalsLabels != null) {
      this.drawTotalsCellContent(context, state, column, row, totalsLabels);
      return;
    }
    super.drawCellContent(context, state, column, row);
  }

  /**
   * Work out where the label and value of a labelled totals cell go. The label
   * is at the left of the cell, and the value keeps the column's alignment in
   * the rest of the cell.
   * `context.font` must be the theme font. It is the same when this returns.
   * @param context The canvas rendering context
   * @param state The render state
   * @param column The visible column
   * @param row The visible row
   * @param labels The labels from longest to shortest. The first that fits
   * beside the value is used. Otherwise the last is used, and the value is
   * truncated if necessary.
   * @returns The layout of the cell
   */
  getTotalsCellLayout(
    context: CanvasRenderingContext2D,
    state: IrisGridRenderState,
    column: VisibleIndex,
    row: VisibleIndex,
    labels: readonly string[]
  ): TotalsCellLayout {
    const { metrics, model, theme } = state;
    const { fontWidthsLower, fontWidthsUpper, modelColumns, modelRows } =
      metrics;
    const { cellHorizontalPadding: gap } = theme;
    const modelColumn = getOrThrow(modelColumns, column);
    const modelRow = getOrThrow(modelRows, row);
    const textAlign = model.textAlignForCell(modelColumn, modelRow) || 'left';
    const { width, x, y } = GridUtils.getTextRenderMetrics(state, column, row);
    let left = x;
    if (textAlign === 'right') {
      left = x - width;
    } else if (textAlign === 'center') {
      left = x - width * 0.5;
    }

    const text = model.textForCell(modelColumn, modelRow);
    const truncationChar = model.truncationCharForCell(modelColumn, modelRow);
    const font = this.getCellFont(state, column, row);
    const truncate = (available: number): string => {
      if (text === '' || available <= 0) {
        return '';
      }
      if (font !== theme.font) {
        context.font = font;
      }
      const truncated = this.getCachedTruncatedString(
        context,
        text,
        available,
        fontWidthsLower.get(font),
        fontWidthsUpper.get(font),
        truncationChar
      );
      // Truncation keeps at least one character, which can still be wider than
      // the room beside the label. Draw no value rather than over the label.
      const isTooWide =
        truncated !== text && context.measureText(truncated).width > available;
      if (font !== theme.font) {
        context.font = theme.font;
      }
      return isTooWide ? '' : truncated;
    };
    const getTextWidth = (labelWidth: number): number =>
      width - labelWidth - gap;

    // The last label is used even if it doesn't fit, as a value without a
    // label could be mistaken for a different aggregation
    let label = labels[labels.length - 1];
    for (let i = 0; i < labels.length - 1; i += 1) {
      const labelWidth = context.measureText(labels[i]).width;
      if (
        text === ''
          ? labelWidth <= width
          : truncate(getTextWidth(labelWidth)) === text
      ) {
        label = labels[i];
        break;
      }
    }
    const labelWidth = context.measureText(label).width;
    const textWidth = getTextWidth(labelWidth);
    return {
      label,
      labelX: left,
      y,
      text,
      truncatedText: truncate(textWidth),
      textAlign,
      textLeft: left + labelWidth + gap,
      textWidth,
      font,
    };
  }

  /**
   * Get the x coordinate to draw the value of a totals cell from with left
   * alignment, as tokens are drawn one segment at a time
   * @param context The canvas rendering context, with the value's font set
   * @param layout The layout of the cell
   * @returns The x coordinate of the left of the value
   */
  getTotalsTextStartX(
    context: CanvasRenderingContext2D,
    { textAlign, textLeft, textWidth, truncatedText }: TotalsCellLayout
  ): number {
    if (textAlign === 'left') {
      return textLeft;
    }
    const valueWidth = context.measureText(truncatedText).width;
    return textAlign === 'right'
      ? textLeft + textWidth - valueWidth
      : textLeft + (textWidth - valueWidth) * 0.5;
  }

  /**
   * Draw a totals cell with a muted label naming its aggregation beside its value
   * @param context The canvas rendering context
   * @param state The render state
   * @param column The visible column
   * @param row The visible row
   * @param labels The labels from longest to shortest, see `getTotalsCellLayout`
   */
  drawTotalsCellContent(
    context: CanvasRenderingContext2D,
    state: IrisGridRenderState,
    column: VisibleIndex,
    row: VisibleIndex,
    labels: readonly string[]
  ): void {
    const { metrics, model, theme } = state;
    const {
      allColumnXs,
      allColumnWidths,
      allRowYs,
      allRowHeights,
      modelColumns,
      modelRows,
    } = metrics;
    const modelColumn = getOrThrow(modelColumns, column);
    const modelRow = getOrThrow(modelRows, row);
    const layout = this.getTotalsCellLayout(
      context,
      state,
      column,
      row,
      labels
    );
    const { label, labelX, y, truncatedText, textAlign, textLeft, textWidth } =
      layout;

    // Floating rows aren't clipped to their cells, and the label is drawn even
    // when it's wider than a narrow column
    context.save();
    context.beginPath();
    context.rect(
      getOrThrow(allColumnXs, column),
      getOrThrow(allRowYs, row),
      getOrThrow(allColumnWidths, column),
      getOrThrow(allRowHeights, row)
    );
    context.clip();

    context.textAlign = 'left';
    context.fillStyle = theme.totalsLabelColor;
    context.fillText(label, labelX, y);

    if (truncatedText !== '') {
      if (layout.font !== theme.font) {
        context.font = layout.font;
      }
      const color =
        model.colorForCell(modelColumn, modelRow, theme) || theme.textColor;
      context.fillStyle = color;
      const tokens = model.tokensForCell(
        modelColumn,
        modelRow,
        truncatedText.length
      );
      if (tokens.length === 0) {
        let textX = textLeft;
        if (textAlign === 'right') {
          textX = textLeft + textWidth;
        } else if (textAlign === 'center') {
          textX = textLeft + textWidth * 0.5;
        }
        context.textAlign = textAlign;
        context.fillText(truncatedText, textX, y);
      } else {
        this.drawTokenizedText(
          context,
          theme,
          truncatedText,
          tokens,
          this.getTotalsTextStartX(context, layout),
          y,
          color
        );
      }
    }
    context.restore();
  }

  getTokenBoxesForVisibleCell(
    column: VisibleIndex,
    row: VisibleIndex,
    state: IrisGridRenderState
  ): TokenBox[] {
    const { context, metrics, model } = state;
    const modelColumn = metrics?.modelColumns.get(column);
    const modelRow = metrics?.modelRows.get(row);
    const labels =
      context != null && modelColumn != null && modelRow != null
        ? model.totalsLabelsForCell(modelColumn, modelRow)
        : null;
    if (labels == null || modelColumn == null || modelRow == null) {
      return super.getTokenBoxesForVisibleCell(column, row, state);
    }

    // The value of a labelled totals cell is beside its label, so its tokens are too
    context.save();
    this.configureContext(context, state);
    const layout = this.getTotalsCellLayout(
      context,
      state,
      column,
      row,
      labels
    );
    const { font, truncatedText, y } = layout;
    const tokens = model.tokensForCell(
      modelColumn,
      modelRow,
      truncatedText.length
    );
    if (tokens.length === 0) {
      context.restore();
      return [];
    }
    context.font = font;
    const x = this.getTotalsTextStartX(context, layout);
    const { actualBoundingBoxAscent, actualBoundingBoxDescent } =
      context.measureText(truncatedText);
    const tokenBoxes = this.getCachedTokenBoxesForVisibleCell(
      truncatedText,
      tokens,
      font,
      'middle',
      actualBoundingBoxAscent + actualBoundingBoxDescent,
      context
    ).map(tokenBox => ({
      ...tokenBox,
      x1: tokenBox.x1 + x,
      y1: tokenBox.y1 + (y - actualBoundingBoxAscent),
      x2: tokenBox.x2 + x,
      y2: tokenBox.y2 + (y - actualBoundingBoxAscent),
    }));
    context.restore();
    return tokenBoxes;
  }

  // Null and empty strings are drawn in italics
  getCellFont(
    state: IrisGridRenderState,
    column: VisibleIndex,
    row: VisibleIndex
  ): GridFont {
    const { metrics, model, theme } = state;
    const { modelColumns, modelRows } = metrics;
    const modelColumn = modelColumns.get(column);
    if (
      modelColumn !== undefined &&
      TableUtils.isTextType(model.columns[modelColumn]?.type)
    ) {
      const value = model.valueForCell(modelColumn, getOrThrow(modelRows, row));
      if (value === null || value === '') {
        return `italic ${theme.font}`;
      }
    }
    return theme.font;
  }

  // This will shrink the size the text may take when the overflow button is rendered
  // The text will truncate to a smaller width and won't overlap the button
  getTextRenderMetrics(
    state: IrisGridRenderState,
    column: VisibleIndex,
    row: VisibleIndex
  ): {
    width: number;
    x: Coordinate;
    y: Coordinate;
  } {
    const textMetrics = GridUtils.getTextRenderMetrics(state, column, row);

    const { mouseX, mouseY, metrics, theme } = state;

    if (mouseX == null || mouseY == null) {
      return textMetrics;
    }

    const { column: mouseColumn, row: mouseRow } = GridUtils.getGridPointFromXY(
      mouseX,
      mouseY,
      metrics
    );

    if (column === mouseColumn && row === mouseRow) {
      const { left } = this.getCellOverflowButtonPosition(
        mouseX,
        mouseY,
        metrics,
        theme
      );
      if (this.shouldRenderOverflowButton(state) && left != null) {
        textMetrics.width = left - metrics.gridX - textMetrics.x;
      }
    }
    return textMetrics;
  }

  getCellOverflowButtonPosition(
    mouseX: Coordinate | null,
    mouseY: Coordinate | null,
    metrics: GridMetrics | undefined,
    theme: IrisGridThemeType
  ): {
    left: Coordinate | null;
    top: Coordinate | null;
    width: number | null;
    height: number | null;
  } {
    const NULL_POSITION = { left: null, top: null, width: null, height: null };
    if (mouseX == null || mouseY == null || metrics == null) {
      return NULL_POSITION;
    }
    const { rowHeight, columnWidth, left, top } = GridUtils.getCellInfoFromXY(
      mouseX,
      mouseY,
      metrics
    );

    if (left == null || columnWidth == null || top == null) {
      return NULL_POSITION;
    }

    const { width: gridWidth, verticalBarWidth } = metrics;
    const { cellHorizontalPadding, iconSize } = theme;

    const width = iconSize + 2 * cellHorizontalPadding;
    const height = rowHeight;
    // Right edge of column or of visible grid, whichever is smaller
    const right = Math.min(
      metrics.gridX + left + columnWidth,
      gridWidth - verticalBarWidth
    );
    const buttonLeft = right - width;
    const buttonTop = metrics.gridY + top;

    return { left: buttonLeft, top: buttonTop, width, height };
  }

  shouldRenderOverflowButton(state: IrisGridRenderState): boolean {
    const { context, mouseX, mouseY, metrics, model, theme } = state;
    if (mouseX == null || mouseY == null) {
      return false;
    }

    const { row, column, modelRow, modelColumn } = GridUtils.getCellInfoFromXY(
      mouseX,
      mouseY,
      metrics
    );

    if (
      row == null ||
      column == null ||
      modelRow == null ||
      modelColumn == null ||
      model.columns[modelColumn] == null ||
      !TableUtils.isStringType(model.columns[modelColumn].type)
    ) {
      return false;
    }

    const labels = model.totalsLabelsForCell(modelColumn, modelRow);
    if (labels != null) {
      // The value of a labelled totals cell only has the room beside its label
      context.save();
      context.font = theme.font;
      const { text: totalsText, truncatedText: truncatedTotalsText } =
        this.getTotalsCellLayout(context, state, column, row, labels);
      context.restore();
      return totalsText !== '' && truncatedTotalsText !== totalsText;
    }

    const text = model.textForCell(modelColumn, modelRow) ?? '';
    const { width: textWidth } = GridUtils.getTextRenderMetrics(
      state,
      column,
      row
    );
    const fontWidthLower = metrics.fontWidthsLower.get(theme.font);
    const fontWidthUpper = metrics.fontWidthsUpper.get(theme.font);

    context.save();
    context.font = theme.font;

    const truncatedText = this.getCachedTruncatedString(
      context,
      text,
      textWidth,
      fontWidthLower,
      fontWidthUpper,
      model.truncationCharForCell(modelColumn, modelRow)
    );
    context.restore();

    return text !== '' && truncatedText !== text;
  }

  drawTreeMarker(
    context: CanvasRenderingContext2D,
    state: IrisGridRenderState,
    columnX: Coordinate,
    rowY: Coordinate,
    treeBox: BoxCoordinates,
    color: string,
    isExpanded: boolean
  ): void {
    IrisGridCellRendererUtils.drawTreeMarker(
      context,
      state,
      columnX,
      rowY,
      treeBox,
      color,
      isExpanded
    );
  }
}

export default IrisGridTextCellRenderer;
