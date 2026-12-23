import $ from 'jquery';
import LayoutManager from '../LayoutManager';
import {
  createLayout,
  cleanupLayout,
  verifyPath,
} from '../test-utils/testUtils';

// Mock jQuery dimension methods and visibility that jsdom doesn't support properly
const setupDimensionMocks = () => {
  // Store original methods
  const originalOffset = $.fn.offset;
  const originalWidth = $.fn.width;
  const originalHeight = $.fn.height;
  const originalOuterWidth = $.fn.outerWidth;
  const originalOuterHeight = $.fn.outerHeight;
  const originalIs = $.fn.is;

  const getDimension = (
    el: JQuery,
    dimension: 'width' | 'height',
    defaultSize: number
  ): number => {
    if (el.length === 0) return 0;
    const element = el[0];
    if (element instanceof HTMLElement) {
      const value = parseInt(element.style[dimension], 10);
      if (!isNaN(value)) return value;
    }
    // Default sizes for layout elements
    const layoutClasses = [
      'lm_goldenlayout',
      'lm_item_container',
      'lm_content',
      'lm_root',
      'lm_stack',
      'lm_items',
      'lm_item',
    ];
    for (const cls of layoutClasses) {
      if (el.hasClass(cls)) return defaultSize;
    }
    return 100;
  };

  // Mock offset - only handles getter case (returns coordinates)
  $.fn.offset = function (this: JQuery) {
    if (this.length === 0) return undefined;
    return { left: 0, top: 0 };
  } as typeof $.fn.offset;

  // Mock width - handles both getter and setter (for chaining)
  $.fn.width = function (this: JQuery, value?: number | string) {
    if (value !== undefined) {
      // Setter - store value and return this for chaining
      this.each(function () {
        if (this instanceof HTMLElement) {
          this.style.width = typeof value === 'number' ? `${value}px` : value;
        }
      });
      return this;
    }
    // Getter
    return getDimension(this, 'width', 800);
  } as typeof $.fn.width;

  // Mock height - handles both getter and setter (for chaining)
  $.fn.height = function (this: JQuery, value?: number | string) {
    if (value !== undefined) {
      // Setter - store value and return this for chaining
      this.each(function () {
        if (this instanceof HTMLElement) {
          this.style.height = typeof value === 'number' ? `${value}px` : value;
        }
      });
      return this;
    }
    // Getter
    return getDimension(this, 'height', 600);
  } as typeof $.fn.height;

  // Mock outerWidth/outerHeight as getters only
  $.fn.outerWidth = function (this: JQuery) {
    return getDimension(this, 'width', 800);
  } as typeof $.fn.outerWidth;

  $.fn.outerHeight = function (this: JQuery) {
    return getDimension(this, 'height', 600);
  } as typeof $.fn.outerHeight;

  // Mock is(':visible') - jsdom doesn't compute visibility
  $.fn.is = function (this: JQuery, selector: string) {
    if (selector === ':visible') {
      // Consider layout elements as visible
      if (this.length === 0) return false;
      const layoutClasses = [
        'lm_goldenlayout',
        'lm_item_container',
        'lm_content',
        'lm_root',
        'lm_stack',
        'lm_items',
        'lm_item',
      ];
      for (const cls of layoutClasses) {
        if (this.hasClass(cls)) return true;
      }
      // Default to visible for elements in the document
      return document.body.contains(this[0]);
    }
    return originalIs.call(this, selector);
  } as typeof $.fn.is;

  return () => {
    $.fn.offset = originalOffset;
    $.fn.width = originalWidth;
    $.fn.height = originalHeight;
    $.fn.outerWidth = originalOuterWidth;
    $.fn.outerHeight = originalOuterHeight;
    $.fn.is = originalIs;
  };
};

describe('supports drag creation', () => {
  let layout: LayoutManager | null = null;

  afterEach(() => {
    cleanupLayout(layout);
    layout = null;
  });

  it('creates a layout', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [
            {
              type: 'component',
              componentState: { html: '<div id="dragsource"></div>' },
              componentName: 'testComponent',
            },
          ],
        },
      ],
    });

    expect(layout.isInitialised).toBe(true);
  });

  it('creates a drag source', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [
            {
              type: 'component',
              componentState: { html: '<div id="dragsource"></div>' },
              componentName: 'testComponent',
            },
          ],
        },
      ],
    });

    const dragSrc = layout.root.contentItems[0].element.find('#dragsource');
    expect(dragSrc.length).toBe(1);

    layout.createDragSource(dragSrc, {
      type: 'component',
      componentState: { html: '<div class="dragged"></div>' },
      componentName: 'testComponent',
    });
  });

  it('creates new components if dragged', async () => {
    const restoreMocks = setupDimensionMocks();

    try {
      layout = await createLayout({
        content: [
          {
            type: 'stack',
            content: [
              {
                type: 'component',
                componentState: { html: '<div id="dragsource"></div>' },
                componentName: 'testComponent',
              },
            ],
          },
        ],
      });

      const dragSrc = layout.root.contentItems[0].element.find('#dragsource');
      layout.createDragSource(dragSrc, {
        type: 'component',
        componentState: { html: '<div class="dragged"></div>' },
        componentName: 'testComponent',
      });

      expect($('.dragged').length).toBe(0);

      // Coordinates within the mocked layout area
      const startX = 100;
      const startY = 100;

      const mousedown = $.Event('mousedown') as JQuery.TriggeredEvent;
      mousedown.pageX = startX;
      mousedown.pageY = startY;
      mousedown.button = 0;
      dragSrc.trigger(mousedown);

      // Move more than _nDistance (10px) to trigger drag
      const mousemove = $.Event('mousemove') as JQuery.TriggeredEvent;
      mousemove.pageX = startX + 50;
      mousemove.pageY = startY + 50;
      $(document).trigger(mousemove);

      // Drop
      $(document).trigger('mouseup');

      expect($('.dragged').length).toBe(1);
      const node = verifyPath('row.0', layout);
      expect(node?.element.find('.dragged').length).toBe(1);
    } finally {
      restoreMocks();
    }
  });
});

describe('drags existing items', () => {
  let layout: LayoutManager | null = null;
  let restoreMocks: (() => void) | null = null;

  beforeEach(() => {
    restoreMocks = setupDimensionMocks();
  });

  afterEach(() => {
    cleanupLayout(layout);
    layout = null;
    restoreMocks?.();
    restoreMocks = null;
  });

  function createComponent(id: string) {
    return {
      type: 'component' as const,
      id,
      componentState: { html: `<div class="${id}"></div>` },
      componentName: 'testComponent',
    };
  }

  function getConfigContent() {
    return JSON.stringify(layout?.toConfig().content);
  }

  /** Picks up a tab of the stack at the given path and moves it to the given position */
  function startTabDrag(
    x: number,
    y: number,
    stackPath = 'stack',
    tabIndex = 0
  ) {
    const tab = verifyPath(stackPath, layout!).header.tabs[tabIndex].element;

    const mousedown = $.Event('mousedown') as JQuery.TriggeredEvent;
    mousedown.pageX = 10;
    mousedown.pageY = 10;
    mousedown.button = 0;
    tab.trigger(mousedown);

    const mousemove = $.Event('mousemove') as JQuery.TriggeredEvent;
    mousemove.pageX = x;
    mousemove.pageY = y;
    $(document).trigger(mousemove);
  }

  function pressEscape() {
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
  }

  it('does not change the layout until the item is dropped', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [createComponent('a'), createComponent('b')],
        },
      ],
    });
    const initialContent = getConfigContent();

    // Right edge of the stack body
    startTabDrag(700, 300);

    expect($('.lm_dragProxy').length).toBe(1);
    expect(getConfigContent()).toBe(initialContent);
    expect(verifyPath('stack', layout).contentItems.length).toBe(2);

    $(document).trigger('mouseup');

    expect($('.lm_dragProxy').length).toBe(0);
    expect(verifyPath('row.0.stack.0', layout).config.id).toBe('b');
    expect(verifyPath('row.1.stack.0', layout).config.id).toBe('a');
  });

  it('shows a dropped item while it is in the document', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [createComponent('a'), createComponent('b')],
        },
      ],
    });
    const { container } = verifyPath('stack.0', layout);
    const isInDocumentWhenShown: boolean[] = [];
    container.on('shown', () => {
      isInDocumentWhenShown.push(
        document.body.contains(container.getElement()[0])
      );
    });

    // Right edge of the stack body, so the item is wrapped in a new stack
    startTabDrag(700, 300);
    $(document).trigger('mouseup');

    expect(verifyPath('row.1.stack.0', layout).config.id).toBe('a');
    expect(isInDocumentWhenShown).toEqual([true]);
  });

  it('drags only the tab of an item in the layout', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [
            { ...createComponent('a'), title: 'Panel A' },
            createComponent('b'),
          ],
        },
      ],
    });
    const stack = verifyPath('stack', layout);

    startTabDrag(700, 300);

    const proxy = $('.lm_dragProxy');
    expect(proxy.find('.lm_title').text()).toBe('Panel A');
    expect(proxy.find('.lm_content').length).toBe(0);
    expect(stack.element.find('.a').length).toBe(1);
    // The tab keeps its offset from the pointer: the mocked tab is at 0,0 and grabbed at 10,10
    expect(proxy[0].style.left).toBe('690px');
    expect(proxy[0].style.top).toBe('290px');

    pressEscape();
  });

  it('cancels the drag with Escape', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [createComponent('a'), createComponent('b')],
        },
      ],
    });
    const initialContent = getConfigContent();
    const onItemDropped = jest.fn();
    layout.on('itemDropped', onItemDropped);

    startTabDrag(700, 300);
    pressEscape();

    expect($('.lm_dragProxy').length).toBe(0);
    expect(onItemDropped).toHaveBeenCalledTimes(1);

    $(document).trigger('mouseup');

    expect(getConfigContent()).toBe(initialContent);
    expect($('.a').length).toBe(1);
  });

  it('leaves the layout unchanged when dropped on its own single item stack', async () => {
    layout = await createLayout({
      content: [{ type: 'stack', content: [createComponent('a')] }],
    });
    const initialContent = getConfigContent();
    const stack = verifyPath('stack', layout);

    startTabDrag(300, 300);
    $(document).trigger('mouseup');

    expect(getConfigContent()).toBe(initialContent);
    expect(verifyPath('stack', layout)).toBe(stack);
    expect(stack.element.find('.a').length).toBe(1);
  });

  it('does not emit stateChanged while dragging from a maximised stack', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [createComponent('a'), createComponent('b')],
        },
      ],
    });
    const stack = verifyPath('stack', layout);
    stack.toggleMaximise();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const initialContent = getConfigContent();
    const onStateChanged = jest.fn();
    layout.on('stateChanged', onStateChanged);

    startTabDrag(700, 300);
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    expect(stack.isMaximised).toBe(false);
    expect(onStateChanged).not.toHaveBeenCalled();

    pressEscape();

    expect(stack.isMaximised).toBe(true);
    expect(getConfigContent()).toBe(initialContent);
  });

  it('does not drop an item into its own descendants', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [
            {
              type: 'column',
              title: 'column',
              content: [{ type: 'stack', content: [createComponent('a')] }],
            },
          ],
        },
      ],
    });
    const initialContent = getConfigContent();
    // Make the inner stack's header the smallest area under the pointer, so it would be the drop target
    const innerHeader = verifyPath('stack.0.column.0.stack', layout).header
      .element[0] as HTMLElement;
    innerHeader.style.width = '40px';
    innerHeader.style.height = '20px';

    startTabDrag(30, 15);
    $(document).trigger('mouseup');

    expect(getConfigContent()).toBe(initialContent);
    expect(verifyPath('stack.0.column.0.stack.0', layout).config.id).toBe('a');
  });

  it('drops an item into an ancestor stack that removing it would empty', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [
            {
              type: 'column',
              title: 'column',
              content: [{ type: 'stack', content: [createComponent('a')] }],
            },
          ],
        },
      ],
    });
    const outerStack = verifyPath('stack', layout);
    // Make the outer stack's header the smallest area under the pointer, so it is the drop target
    const outerHeader = outerStack.header.element[0] as HTMLElement;
    outerHeader.style.width = '40px';
    outerHeader.style.height = '20px';

    startTabDrag(30, 15, 'stack.0.column.0.stack');
    $(document).trigger('mouseup');

    expect(verifyPath('stack', layout)).toBe(outerStack);
    expect(outerStack.contentItems.length).toBe(1);
    expect(outerStack.contentItems[0].config.id).toBe('a');
    expect(outerStack.element.find('.a').length).toBe(1);
  });

  it('shows a row or column tab dropped on a root edge', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [
            {
              type: 'column',
              title: 'column',
              content: [{ type: 'stack', content: [createComponent('a')] }],
            },
            createComponent('b'),
          ],
        },
      ],
    });
    const column = verifyPath('stack.0', layout);

    // Left edge of the root
    startTabDrag(20, 300);
    $(document).trigger('mouseup');

    expect(verifyPath('row.0', layout)).toBe(column);
    expect(column.element[0].style.display).not.toBe('none');
    expect($('.a').closest('.lm_item_container')[0].style.display).not.toBe(
      'none'
    );
  });

  it('keeps the grab offset of a tab dragged from a maximised stack', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [createComponent('a'), createComponent('b')],
        },
      ],
    });
    const stack = verifyPath('stack', layout);
    const tabElement = stack.header.tabs[0].element[0];
    stack.toggleMaximise();
    // The tab is at the top left while maximised, and moves when the stack is un-maximised
    const mockedOffset = $.fn.offset;
    $.fn.offset = function (this: JQuery) {
      if (this[0] === tabElement && !stack.isMaximised) {
        return { left: 400, top: 300 };
      }
      return mockedOffset.call(this);
    } as typeof $.fn.offset;

    try {
      startTabDrag(700, 300);
    } finally {
      $.fn.offset = mockedOffset;
    }

    // Grabbed at 10,10 with the tab at 0,0
    const proxy = $('.lm_dragProxy');
    expect(proxy[0].style.left).toBe('690px');
    expect(proxy[0].style.top).toBe('290px');

    pressEscape();
  });

  it('reorders a tab after the header autoscrolls away from its position', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [
            createComponent('a'),
            createComponent('b'),
            createComponent('c'),
          ],
        },
      ],
    });
    const stack = verifyPath('stack', layout);
    const mockRect = (element: HTMLElement, left: number, right: number) =>
      jest.spyOn(element, 'getBoundingClientRect').mockReturnValue({
        left,
        right,
        width: right - left,
        top: 0,
        bottom: 20,
        height: 20,
      } as DOMRect);
    mockRect(stack.header.tabsContainer[0], 0, 300);
    stack.header.tabs.forEach((tab: { element: JQuery }, i: number) =>
      mockRect(tab.element[0] as HTMLElement, i * 100, (i + 1) * 100)
    );

    // Over the right half of its own tab, which is a no-op
    startTabDrag(60, 75);
    // The header autoscrolls and moves the drop position after the last tab
    stack._highlightHeaderDropZone(250);
    $(document).trigger('mouseup');

    expect(
      stack.contentItems.map(
        (item: { config: { id: string } }) => item.config.id
      )
    ).toEqual(['b', 'c', 'a']);
  });

  it('moves a tab to the blank header space after the last tab', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [
            createComponent('a'),
            createComponent('b'),
            createComponent('c'),
          ],
        },
      ],
    });
    const stack = verifyPath('stack', layout);
    const mockRect = (element: HTMLElement, left: number, right: number) =>
      jest.spyOn(element, 'getBoundingClientRect').mockReturnValue({
        left,
        right,
        width: right - left,
        top: 0,
        bottom: 20,
        height: 20,
      } as DOMRect);
    mockRect(stack.header.tabsContainer[0], 0, 400);
    // The header spans the stack, so the blank space after the tabs is part of it
    (stack.header.element[0] as HTMLElement).style.width = '800px';
    stack.header.tabs.forEach((tab: { element: JQuery }, i: number) =>
      mockRect(tab.element[0] as HTMLElement, i * 100, (i + 1) * 100)
    );

    // Over the left half of its own tab, then the blank space after the last tab
    startTabDrag(120, 75, 'stack', 1);
    const mousemove = $.Event('mousemove') as JQuery.TriggeredEvent;
    mousemove.pageX = 350;
    mousemove.pageY = 75;
    $(document).trigger(mousemove);
    $(document).trigger('mouseup');

    expect(
      stack.contentItems.map(
        (item: { config: { id: string } }) => item.config.id
      )
    ).toEqual(['a', 'c', 'b']);
  });

  it('ends the drag when the dragged item is closed', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [createComponent('a'), createComponent('b')],
        },
      ],
    });
    const onStateChanged = jest.fn();
    layout.on('stateChanged', onStateChanged);

    startTabDrag(700, 300);
    verifyPath('stack.0', layout).close();

    expect($('.lm_dragProxy').length).toBe(0);

    $(document).trigger('mouseup');
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    expect(onStateChanged).toHaveBeenCalled();
    expect(verifyPath('stack', layout).contentItems.length).toBe(1);
    expect(verifyPath('stack.0', layout).config.id).toBe('b');
  });

  it('does not maximise a stack again when its only dragged item is closed', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'row',
          content: [
            { type: 'stack', content: [createComponent('a')] },
            { type: 'stack', content: [createComponent('b')] },
          ],
        },
      ],
    });
    verifyPath('row.0', layout).toggleMaximise();

    startTabDrag(700, 300, 'row.0');
    verifyPath('row.0.0', layout).close();

    expect(layout.toConfig().maximisedItemId).toBeUndefined();
    expect(verifyPath('stack.0', layout).config.id).toBe('b');
  });

  it('cancels a drag from a drag source and can drag from it again', async () => {
    layout = await createLayout({
      content: [
        {
          type: 'stack',
          content: [
            {
              type: 'component',
              componentState: { html: '<div id="dragsource"></div>' },
              componentName: 'testComponent',
            },
          ],
        },
      ],
    });
    const initialContent = getConfigContent();
    const dragSrc = layout.root.contentItems[0].element.find('#dragsource');
    layout.createDragSource(dragSrc, {
      type: 'component',
      componentState: { html: '<div class="dragged"></div>' },
      componentName: 'testComponent',
    });

    const drag = () => {
      const mousedown = $.Event('mousedown') as JQuery.TriggeredEvent;
      mousedown.pageX = 100;
      mousedown.pageY = 100;
      mousedown.button = 0;
      dragSrc.trigger(mousedown);

      const mousemove = $.Event('mousemove') as JQuery.TriggeredEvent;
      mousemove.pageX = 150;
      mousemove.pageY = 150;
      $(document).trigger(mousemove);
    };

    drag();
    expect($('.dragged').length).toBe(1);
    pressEscape();
    $(document).trigger('mouseup');

    expect($('.dragged').length).toBe(0);
    expect(getConfigContent()).toBe(initialContent);

    drag();
    $(document).trigger('mouseup');

    expect(verifyPath('row.0', layout)?.element.find('.dragged').length).toBe(
      1
    );
  });
});
