/* eslint-disable class-methods-use-this */
import { EMPTY_ARRAY, getOrThrow } from '@deephaven/utils';
import CellRenderer from './CellRenderer';
import { isExpandableGridModel } from './ExpandableGridModel';
import { type VisibleIndex } from './GridMetrics';
import { type GridRenderState } from './GridRendererTypes';
import { type GridFont, type GridTheme } from './GridTheme';
import GridUtils, { type TokenBox, type Token } from './GridUtils';
import memoizeClear from './memoizeClear';
import type TokenBoxCellRenderer from './TokenBoxCellRenderer';

const NON_WHITESPACE_REGEX = /\S/;

class TextCellRenderer extends CellRenderer implements TokenBoxCellRenderer {
  /**
   * Longest text to check for being only whitespace before drawing.
   * Longer text is drawn normally, as truncation only reads the characters that fit.
   */
  static MAX_WHITESPACE_CHECK_LENGTH = 256;

  /**
   * Get the font to draw the text of a cell in.
   * Override this to draw some cells in a different font, rather than setting `context.font`.
   * The renderer doesn't read `context.font` for each cell, as that is slow.
   * @param state The GridRenderState
   * @param column The visible column
   * @param row The visible row
   * @returns The font to draw the cell text in
   */
  getCellFont(
    state: GridRenderState,
    column: VisibleIndex,
    row: VisibleIndex
  ): GridFont {
    return state.theme.font;
  }

  drawCellContent(
    context: CanvasRenderingContext2D,
    state: GridRenderState,
    column: VisibleIndex,
    row: VisibleIndex
  ): void {
    const { metrics, model, theme } = state;
    const {
      fontWidthsLower,
      fontWidthsUpper,
      modelColumns,
      modelRows,
      allRowHeights,
      firstColumn,
    } = metrics;
    const isFirstColumn = column === firstColumn;
    const { textColor } = theme;
    const rowHeight = getOrThrow(allRowHeights, row);
    const modelRow = getOrThrow(modelRows, row);
    const modelColumn = getOrThrow(modelColumns, column);
    const text = model.textForCell(modelColumn, modelRow);
    const truncationChar = model.truncationCharForCell(modelColumn, modelRow);

    // Whitespace draws nothing, unless it's too wide and replaced with the truncation char
    if (
      text &&
      rowHeight > 0 &&
      (truncationChar != null ||
        text.length > TextCellRenderer.MAX_WHITESPACE_CHECK_LENGTH ||
        NON_WHITESPACE_REGEX.test(text))
    ) {
      const textAlign = model.textAlignForCell(modelColumn, modelRow) || 'left';
      context.textAlign = textAlign;

      const color =
        model.colorForCell(modelColumn, modelRow, theme) || textColor;
      context.fillStyle = color;

      const {
        width: textWidth,
        x: textX,
        y: textY,
      } = GridUtils.getTextRenderMetrics(state, column, row);

      const font = this.getCellFont(state, column, row);
      const isThemeFont = font === theme.font;
      if (!isThemeFont) {
        context.font = font;
      }
      const fontWidthLower = fontWidthsLower.get(font);
      const fontWidthUpper = fontWidthsUpper.get(font);
      const truncatedText = this.getCachedTruncatedString(
        context,
        text,
        textWidth,
        fontWidthLower,
        fontWidthUpper,
        truncationChar
      );

      const tokens = model.tokensForCell(
        modelColumn,
        modelRow,
        truncatedText.length
      );

      if (truncatedText) {
        if (tokens.length === 0) {
          // Measuring is only needed to position tokens and their underlines
          context.fillText(truncatedText, textX, textY);
        } else {
          this.drawTokenizedText(
            context,
            theme,
            truncatedText,
            tokens,
            textX,
            textY,
            color
          );
        }
      }

      if (!isThemeFont) {
        context.font = theme.font;
      }
    }

    if (
      isFirstColumn &&
      isExpandableGridModel(model) &&
      model.hasExpandableRows
    ) {
      this.drawCellRowTreeMarker(context, state, row);
    }
  }

  /**
   * Draw text with its tokens (e.g. links) styled and underlined, one segment
   * at a time starting from `x`
   * @param context The canvas rendering context
   * @param theme The grid theme
   * @param text The text to draw, already truncated to fit
   * @param tokens The tokens in the text
   * @param x The x coordinate to start drawing at
   * @param y The y coordinate of the text
   * @param color The color of text outside tokens
   */
  protected drawTokenizedText(
    context: CanvasRenderingContext2D,
    theme: GridTheme,
    text: string,
    tokens: readonly Token[],
    x: number,
    y: number,
    color: string
  ): void {
    let tokenIndex = 0;
    let textStart = 0;
    let left = x;
    const { actualBoundingBoxDescent } = context.measureText(text);

    while (textStart < text.length) {
      const nextToken = tokens[tokenIndex];
      const token = textStart === nextToken?.start ? nextToken : null;
      const textEnd = token?.end ?? nextToken?.start ?? text.length;
      const value = text.substring(textStart, textEnd);
      const { width } = context.measureText(value);

      // Set the styling based on the token, then draw the text
      if (token != null) {
        const widthOfUnderline = value.endsWith('…')
          ? width - context.measureText('…').width
          : width;
        context.fillStyle = theme.hyperlinkColor;
        context.fillText(value, left, y);
        context.fillRect(
          left,
          y + actualBoundingBoxDescent,
          widthOfUnderline,
          1
        );
      } else {
        context.fillStyle = color;
        context.fillText(value, left, y);
      }

      left += width;
      textStart = textEnd;
      if (token != null) tokenIndex += 1;
    }
    context.fillStyle = color;
  }

  /**
   * Gets the token boxes that are visible in the cell
   * @param column The visible column
   * @param row The visible row
   * @param state The GridRenderState
   * @returns An array of TokenBox of visible tokens or empty array with coordinates relative to gridX and gridY
   */
  getTokenBoxesForVisibleCell(
    column: VisibleIndex,
    row: VisibleIndex,
    state: GridRenderState
  ): TokenBox[] {
    const { metrics, context, model, theme } = state;

    if (context == null || metrics == null) {
      return EMPTY_ARRAY as unknown as TokenBox[];
    }

    const { modelRows, modelColumns } = metrics;
    const modelRow = getOrThrow(modelRows, row);
    const modelColumn = getOrThrow(modelColumns, column);

    const text = model.textForCell(modelColumn, modelRow);
    const {
      width: textWidth,
      x: textX,
      y: textY,
    } = GridUtils.getTextRenderMetrics(state, column, row);

    const { fontWidthsLower, fontWidthsUpper } = metrics;

    // Set the font and baseline and change it back after
    context.save();
    this.configureContext(context, state);
    const font = this.getCellFont(state, column, row);
    if (font !== theme.font) {
      context.font = font;
    }

    const fontWidthLower = fontWidthsLower.get(font);
    const fontWidthUpper = fontWidthsUpper.get(font);
    const truncationChar = model.truncationCharForCell(modelColumn, modelRow);
    const truncatedText = this.getCachedTruncatedString(
      context,
      text,
      textWidth,
      fontWidthLower,
      fontWidthUpper,
      truncationChar
    );

    const { actualBoundingBoxAscent, actualBoundingBoxDescent } =
      context.measureText(truncatedText);
    const textHeight = actualBoundingBoxAscent + actualBoundingBoxDescent;

    const tokens = model.tokensForCell(
      modelColumn,
      modelRow,
      truncatedText.length
    );

    // Check if the truncated text contains a link
    if (tokens.length === 0) {
      context.restore();
      return EMPTY_ARRAY as unknown as TokenBox[];
    }

    const cachedTokenBoxes = this.getCachedTokenBoxesForVisibleCell(
      truncatedText,
      tokens,
      font,
      'middle',
      textHeight,
      context
    ).map(tokenBox => ({
      x1: tokenBox.x1 + textX,
      y1: tokenBox.y1 + (textY - actualBoundingBoxAscent),
      x2: tokenBox.x2 + textX,
      y2: tokenBox.y2 + (textY - actualBoundingBoxAscent),
      token: tokenBox.token,
    }));

    context.restore();

    return cachedTokenBoxes;
  }

  configureContext(
    context: CanvasRenderingContext2D,
    state: GridRenderState
  ): void {
    const { theme } = state;
    context.font = theme.font;
    context.textBaseline = 'middle';
    context.lineCap = 'butt';
  }

  /**
   * Returns an array of token boxes with the coordinates relative to the top left corner of the text
   */
  getCachedTokenBoxesForVisibleCell = memoizeClear(
    (
      truncatedText: string,
      tokens: readonly Token[],
      // _font and _baseline are passed in so value is re-calculated when they change
      // They should already be set on the `context`, so they are not used in this method
      _font: string,
      _baseline: CanvasTextBaseline,
      textHeight: number,
      context: CanvasRenderingContext2D
    ): TokenBox[] => {
      const top = 0;
      const bottom = textHeight;

      const tokenBoxes: TokenBox[] = [];

      // The index where the last token ended
      let lastTokenEnd = 0;
      // The width of the text preceding the current token
      let currentTextWidth = 0;
      // Loop through array and push them to array
      for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i];
        const { start, end } = token;
        // The last token value is calculated based on the full text so the value needs to be truncated
        const value =
          end > truncatedText.length
            ? truncatedText.substring(start)
            : token.value;

        // Add the width of the text in between this token and the last token
        currentTextWidth += context.measureText(
          truncatedText.substring(lastTokenEnd, start)
        ).width;
        const tokenWidth = context.measureText(value).width;

        // Check if the x position is less than the grid x, then tokenWidth should be shifted by gridX - startX

        const left = currentTextWidth;
        const right = left + tokenWidth;

        const newTokenBox: TokenBox = {
          x1: left,
          y1: top,
          x2: right,
          y2: bottom,
          token,
        };

        tokenBoxes.push(newTokenBox);

        lastTokenEnd = end;
        currentTextWidth += tokenWidth;
      }

      return tokenBoxes;
    },
    { max: 10000 }
  );
}

export default TextCellRenderer;
