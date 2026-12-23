import $ from 'jquery';
import type { AbstractContentItem, ItemArea, Stack } from '../items';
import { isStack } from '../items';
import type LayoutManager from '../LayoutManager';
import type { DragListener } from '../utils';
import { stripTags, EventEmitter } from '../utils';
import type { BubblingEvent } from '../utils';

/**
 * This class creates a temporary container
 * for the component whilst it is being dragged
 * and handles drag events
 *
 * @param x The initial x position
 * @param y The initial y position
 * @param dragListener
 * @param layoutManager
 * @param contentItem
 * @param originalParent
 */
export default class DragProxy extends EventEmitter {
  private static _template =
    '<div class="lm_dragProxy">' +
    '<div class="lm_header">' +
    '<ul class="lm_tabs">' +
    '<li class="lm_tab lm_active"><i class="lm_left"></i>' +
    '<span class="lm_title"></span>' +
    '<i class="lm_right"></i></li>' +
    '</ul>' +
    '</div>' +
    '<div class="lm_content"></div>' +
    '</div>';

  private _dragListener: DragListener;
  private _layoutManager: LayoutManager;
  private _contentItem: AbstractContentItem;
  private _originalParent: Stack | null;

  private _area: ItemArea | null = null;
  private _lastValidArea: ItemArea | null = null;

  /**
   * Items created by a drag source aren't in the layout yet, so they render inside the proxy.
   * Items already in the layout are left alone, and the proxy is just their tab.
   */
  private _rendersContent: boolean;
  private _wasMaximised = false;
  private _isFinished = false;
  private _isItemDestroyed = false;

  /** Offset from the pointer to the proxy, so a dragged tab stays where it was grabbed */
  private _grabOffsetX = 0;
  private _grabOffsetY = 0;

  private _minX: number;
  private _maxX: number;
  private _minY: number;
  private _maxY: number;
  private _width: number;
  private _height: number;
  private _sided?: boolean;

  element: JQuery<HTMLElement>;
  childElementContainer: JQuery<HTMLElement>;
  private _proxyTab: JQuery<HTMLElement>;

  constructor(
    x: number,
    y: number,
    dragListener: DragListener,
    layoutManager: LayoutManager,
    contentItem: AbstractContentItem,
    originalParent: Stack | null
  ) {
    super();

    this._dragListener = dragListener;
    this._layoutManager = layoutManager;
    this._contentItem = contentItem;
    this._originalParent = originalParent;
    this._rendersContent = contentItem.parent == null;

    this._onKeyDown = this._onKeyDown.bind(this);

    this._dragListener.on('drag', this._onDrag, this);
    this._dragListener.on('dragStop', this._onDrop, this);
    this._dragListener.on('dragCancel', this._onCancel, this);
    this._contentItem.on('itemDestroyed', this._onItemDestroyed, this);
    document.addEventListener('keydown', this._onKeyDown, true);

    this._layoutManager._$deferStateChanges();

    // Measure before un-maximising the stack below, which moves the tab
    const tabOffset = this._rendersContent
      ? undefined
      : this._contentItem.tab?.element.offset();
    if (tabOffset != null) {
      this._grabOffsetX = tabOffset.left - x;
      this._grabOffsetY = tabOffset.top - y;
    }

    if (originalParent?.isMaximised === true) {
      this._wasMaximised = true;
      originalParent.toggleMaximise();
    }

    // size the tab drop placeholder to match the dragged tab
    if (this._contentItem.tab && this._contentItem.tab.element) {
      this._layoutManager.tabDropPlaceholder.width(
        this._contentItem.tab.element.outerWidth(true) ?? 0
      );
      this._layoutManager.tabDropPlaceholder.height(
        this._contentItem.tab.element.outerHeight(true) ?? 0
      );
    }

    this.element = $(DragProxy._template);
    if (!this._rendersContent) {
      this.element.addClass('lm_dragProxy_tab');
      this.element.find('.lm_content').remove();
    } else if (originalParent && originalParent._side) {
      this._sided = originalParent._sided;
      this.element.addClass('lm_' + originalParent._side);
      if (['right', 'bottom'].indexOf(originalParent._side.toString()) >= 0)
        this.element.find('.lm_content').after(this.element.find('.lm_header'));
    }
    this._proxyTab = this.element.find('.lm_tab');
    this._proxyTab.attr(
      'title',
      stripTags(this._contentItem.config.title ?? '')
    );
    this.element.find('.lm_title').text(this._contentItem.config.title ?? '');
    this.childElementContainer = this.element.find('.lm_content');

    if (this._rendersContent) {
      this.childElementContainer.append(contentItem.element);
    }

    this._layoutManager._$calculateItemAreas(this._contentItem);

    $(document.body).append(this.element);

    // Need to set dimensions after adding the element, or `Component.setSize()` will not pass the `.is('visible')` test and won't update
    this._setDimensions();

    // there's no content tab to use yet, use the proxy tab size for placeholder sizing, after it's created
    if (!this._contentItem.tab && this._proxyTab.length) {
      this._layoutManager.tabDropPlaceholder.width(
        this._proxyTab.outerWidth(true) ?? 0
      );
      this._layoutManager.tabDropPlaceholder.height(
        this._proxyTab.outerHeight(true) ?? 0
      );
    }

    var offset = this._layoutManager.container.offset();

    this._minX = offset?.left ?? 0;
    this._minY = offset?.top ?? 0;
    this._maxX = (this._layoutManager.container.width() ?? 0) + this._minX;
    this._maxY = (this._layoutManager.container.height() ?? 0) + this._minY;
    this._width = this.element.width() ?? 0;
    this._height = this.element.height() ?? 0;

    this._setDropPosition(x, y);

    this._layoutManager.emit('itemPickedUp', this._contentItem);
  }

  /**
   * Callback on every mouseMove event during a drag. Determines if the drag is
   * still within the valid drag area and calls the layoutManager to highlight the
   * current drop area
   *
   * @param offsetX The difference from the original x position in px
   * @param offsetY The difference from the original y position in px
   * @param event
   */
  _onDrag(offsetX: number, offsetY: number, event: JQuery.TriggeredEvent) {
    const x = event.pageX ?? 0;
    const y = event.pageY ?? 0;
    const isWithinContainer =
      x > this._minX && x < this._maxX && y > this._minY && y < this._maxY;

    if (
      !isWithinContainer &&
      this._layoutManager.config.settings.constrainDragToContainer === true
    ) {
      return;
    }

    this._setDropPosition(x, y);
  }

  /**
   * Sets the target position, highlighting the appropriate area
   *
   * @param x The x position in px
   * @param y The y position in px
   */
  _setDropPosition(x: number, y: number) {
    this.element.css({
      left: x + this._grabOffsetX,
      top: y + this._grabOffsetY,
    });
    this._area = this._layoutManager._$getArea(x, y);

    if (this._area === null) {
      return;
    }

    this._lastValidArea = this._area;

    if (this._isOriginalStack(this._area)) {
      this._layoutManager.tabDropPlaceholder.remove();
      this._layoutManager.dropTargetIndicator?.hide();
      return;
    }

    this._area.contentItem._$highlightDropZone(x, y, this._area);

    if (this._isTabPlaceholderBesideOwnTab()) {
      this._highlightOwnTab();
    }
  }

  /**
   * Whether dropping on the area would put the item back where it already is.
   * Uses the stack's current header drop index, as the header can also move it while autoscrolling.
   *
   * @param area The area being dropped on
   */
  _isOriginalPosition(area: ItemArea) {
    if (this._isOriginalStack(area)) {
      return true;
    }
    if (
      this._originalParent == null ||
      area.contentItem !== this._originalParent
    ) {
      return false;
    }
    const dropIndex = this._originalParent._$getHeaderDropIndex();
    const index = this._originalParent.contentItems.indexOf(this._contentItem);
    return dropIndex === index || dropIndex === index + 1;
  }

  /**
   * Dropping an item onto the stack it is the only child of can't change the layout.
   * It also can't be handled as a regular drop, as removing the item first would destroy that stack.
   *
   * @param area The area to check
   */
  _isOriginalStack(area: ItemArea) {
    return (
      this._originalParent != null &&
      area.contentItem === this._originalParent &&
      this._originalParent.contentItems.length === 1 &&
      this._originalParent.contentItems[0] === this._contentItem
    );
  }

  /**
   * The dragged tab stays in its header during the drag, so a tab drop placeholder
   * right next to it marks the position the tab is already in.
   */
  _isTabPlaceholderBesideOwnTab() {
    const tabElement = this._contentItem.tab?.element.get(0);
    const placeholder = this._layoutManager.tabDropPlaceholder;
    return (
      tabElement != null &&
      (placeholder.prev().get(0) === tabElement ||
        placeholder.next().get(0) === tabElement)
    );
  }

  /**
   * Highlights the dragged tab itself instead of a placeholder beside it,
   * so the other tabs don't shift over for a drop that changes nothing
   */
  _highlightOwnTab() {
    const tabElement = this._contentItem.tab?.element;
    const headerElement = this._originalParent?.header.element;
    if (tabElement == null || headerElement == null) {
      return;
    }

    this._layoutManager.tabDropPlaceholder.remove();

    const tabLeft = tabElement.offset()?.left ?? 0;
    const headerTop = headerElement.offset()?.top ?? 0;
    this._layoutManager.dropTargetIndicator?.highlightArea({
      x1: tabLeft,
      x2: tabLeft + (tabElement.outerWidth() ?? 0),
      y1: headerTop,
      y2: headerTop + (headerElement.innerHeight() ?? 0),
    });
  }

  /**
   * Callback when the drag has finished. Moves the item to the drop area,
   * or leaves the layout unchanged if there is nowhere to drop it.
   */
  _onDrop() {
    /*
     * If the pointer isn't over a valid drop area right now, use the last one it was over
     */
    const area = this._area ?? this._lastValidArea;
    if (area == null || this._isOriginalPosition(area)) {
      this._cancel();
      return;
    }

    this._layoutManager.dropTargetIndicator?.hide();
    try {
      this._removeFromTree(area);
      area.contentItem._$onDrop(this._contentItem, area);
    } catch (e) {
      // Always end the drag, so state changes aren't held back forever
      this._finish();
      throw e;
    }

    // Its old stack hid the item when activating a sibling. Stacks show the item they add,
    // but rows, columns and root don't, so show it here.
    if (
      !this._rendersContent &&
      this._contentItem.parent != null &&
      !isStack(this._contentItem.parent)
    ) {
      this._contentItem._$show();
    }

    this._finish();
  }

  _onCancel() {
    this._cancel();
  }

  /**
   * The item can be closed while it is dragged, e.g. by a panel closing itself. There is nothing left to drop.
   *
   * @param event The bubbling event, which may have come from a descendant of the item
   */
  _onItemDestroyed(event: BubblingEvent) {
    if (event.origin !== this._contentItem) {
      return;
    }
    this._isItemDestroyed = true;
    this._dragListener.cancelDrag();
    this._cancel();
  }

  _onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape') {
      return;
    }
    // Capture phase, so the focused panel doesn't also handle the Escape
    event.preventDefault();
    event.stopPropagation();
    this._dragListener.cancelDrag();
  }

  /**
   * Ends the drag without changing the layout
   */
  _cancel() {
    if (this._isFinished) {
      return;
    }

    this._layoutManager.dropTargetIndicator?.hide();
    this._layoutManager.tabDropPlaceholder.remove();

    if (this._rendersContent) {
      if (!this._isItemDestroyed) {
        // Not part of the layout, so destroy it to ensure clean up happens
        this._contentItem._$destroy();
      }
    } else if (this._wasMaximised && !this._isItemDestroyed) {
      // When the item was closed, its stack may be about to be removed too, so it isn't maximised again
      this._originalParent?.toggleMaximise();
    }

    this._finish();
  }

  _finish() {
    if (this._isFinished) {
      return;
    }
    this._isFinished = true;

    this._contentItem.off('itemDestroyed', this._onItemDestroyed, this);
    this._dragListener.off('drag', this._onDrag, this);
    this._dragListener.off('dragStop', this._onDrop, this);
    this._dragListener.off('dragCancel', this._onCancel, this);
    document.removeEventListener('keydown', this._onKeyDown, true);

    this.element.remove();

    this._layoutManager._$resumeStateChanges();
    this._layoutManager.emit('itemDropped', this._contentItem);
  }

  /**
   * Removes the item from its original position within the tree, right before it is dropped
   *
   * @param area The area the item is being dropped on
   */
  _removeFromTree(area: ItemArea) {
    const { parent } = this._contentItem;
    if (parent == null) {
      return;
    }

    const destination = area.contentItem;
    const destinationChildCount = destination.contentItems.length;
    const destinationChildIndex = destination.contentItems.findIndex(child =>
      this._isWithin(this._contentItem, child)
    );

    // Removing the item also removes the containers it leaves empty, and the destination can be one of them.
    // Keep it, so the item can still be dropped into it.
    const { isClosable } = destination.config;
    destination.config.isClosable = false;
    try {
      // Detach first, as removing the last item of a stack destroys the stack, and jQuery's remove()
      // on the stack would also clear the item element's data and event handlers
      this._contentItem.element.detach();
      parent.removeChild(this._contentItem, true);
    } finally {
      destination.config.isClosable = isClosable;
    }
    this._contentItem._$setParent(null);

    if (
      isStack(destination) &&
      destinationChildIndex >= 0 &&
      destination.contentItems.length < destinationChildCount
    ) {
      destination._$adjustDropIndexForRemovedChild(destinationChildIndex);
    }
  }

  _isWithin(item: AbstractContentItem, ancestor: AbstractContentItem) {
    for (let i: AbstractContentItem | null = item; i != null; i = i.parent) {
      if (i === ancestor) {
        return true;
      }
    }
    return false;
  }

  /**
   * Updates the DragProxy's dimensions
   */
  _setDimensions() {
    if (!this._rendersContent) {
      return;
    }

    const dimensions = this._layoutManager.config.dimensions;
    let width = dimensions.dragProxyWidth;
    let height = dimensions.dragProxyHeight;

    this.element.width(width);
    this.element.height(height);
    width -= this._sided ? dimensions.headerHeight : 0;
    height -= !this._sided ? dimensions.headerHeight : 0;
    this.childElementContainer.width(width);
    this.childElementContainer.height(height);
    this._contentItem.element.width(width);
    this._contentItem.element.height(height);
    this._contentItem.callDownwards('_$show');
    this._contentItem.callDownwards('setSize');
  }
}
