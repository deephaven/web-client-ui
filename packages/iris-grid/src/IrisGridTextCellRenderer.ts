/* eslint-disable class-methods-use-this */
import {
  type BoxCoordinates,
  type Coordinate,
  getOrThrow,
  type GridFont,
  type GridMetrics,
  GridUtils,
  TextCellRenderer,
  type VisibleIndex,
} from '@deephaven/grid';
import { TableUtils } from '@deephaven/jsapi-utils';
import { type IrisGridRenderState } from './IrisGridRenderer';
import IrisGridCellRendererUtils from './IrisGridCellRendererUtils';
import type { IrisGridThemeType } from './IrisGridTheme';

class IrisGridTextCellRenderer extends TextCellRenderer {
  drawCellContent(
    context: CanvasRenderingContext2D,
    state: IrisGridRenderState,
    column: VisibleIndex,
    row: VisibleIndex
  ): void {
    if (state.metrics.modelColumns.get(column) === undefined) {
      return;
    }
    super.drawCellContent(context, state, column, row);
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
