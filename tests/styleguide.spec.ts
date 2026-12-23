/* eslint-disable no-await-in-loop */
import { expect, test } from '@playwright/test';
import {
  clickCell,
  getCellLocation,
  getCursorCell,
  getGridDescription,
  getSelectedCells,
  getSelectedRows,
  waitForGrid,
} from '@deephaven/playwright-grid';

const sampleSectionIds: string[] = [
  'sample-section-typography',
  'sample-section-colors',
  'sample-section-theme-color-palette',
  'sample-section-semantic-colors',
  'sample-section-chart-colors',
  'sample-section-editor-colors',
  'sample-section-grid-colors',
  'sample-section-component-colors',
  'sample-section-golden-layout',
  'sample-section-buttons-regular',
  'sample-section-buttons-inline',
  'sample-section-buttons-socketed',
  'sample-section-links',
  'sample-section-progress',
  'sample-section-inputs',
  'sample-section-item-list-inputs',
  'sample-section-draggable-lists',
  'sample-section-time-slider-inputs',
  'sample-section-dialog',
  'sample-section-modals',
  'sample-section-context-menus',
  'sample-section-dropdown-menus',
  'sample-section-navigations',
  'sample-section-list-views',
  'sample-section-table-views',
  'sample-section-pickers',
  'sample-section-toast',
  'sample-section-tooltips',
  'sample-section-icons',
  'sample-section-editors',
  'sample-section-grids-grid',
  'sample-section-grids-static',
  'sample-section-grids-data-bar',
  'sample-section-grids-quadrillion',
  'sample-section-grids-async',
  'sample-section-grids-tree',
  'sample-section-grids-iris',
  'sample-section-grids-iris-compact',
  'sample-section-grids-iris-spacious',
  'sample-section-charts',
  'sample-section-error-views',
  'sample-section-xcomponents',
  'sample-section-spectrum-buttons',
  'sample-section-spectrum-collections',
  'sample-section-spectrum-content',
  'sample-section-spectrum-forms',
  'sample-section-spectrum-overlays',
  'sample-section-spectrum-well',
  'sample-section-checkbox-groups',
];
const buttonSectionIds: string[] = [
  'sample-section-buttons-regular',
  'sample-section-buttons-inline',
  'sample-section-buttons-socketed',
];

test('UI regression test - Styleguide section count', async ({ page }) => {
  await page.goto('/ide/styleguide');

  const sampleSections = await page.locator(
    '.sample-section:not(.sample-section-e2e-ignore)'
  );

  await expect(sampleSections).toHaveCount(sampleSectionIds.length, {
    timeout: 45000,
  });
});

test('UI regression test - Styleguide button section count', async ({
  page,
}) => {
  await page.goto('/ide/styleguide');

  const buttonSections = await page.locator('[id^="sample-section-buttons-"]');

  await expect(buttonSections).toHaveCount(buttonSectionIds.length, {
    timeout: 45000,
  });
});

// Iterate over all sample sections and take a screenshot of each one.
sampleSectionIds.forEach(id => {
  test(`UI regression test - Styleguide section - ${id}`, async ({ page }) => {
    // Fail quickly if console errors are detected
    page.on('console', msg => {
      if (msg.type() === 'error') {
        throw new Error(msg.text());
      }
    });

    // Isolate the section
    await page.goto(`/ide/styleguide?isolateSection=true#${id}`);

    const sampleSection = page.locator(`#${id}`);

    await expect(sampleSection).toHaveScreenshot(
      `${id.replace(/^sample-section-/, '')}.png`,
      { timeout: 45000 }
    );
  });
});

buttonSectionIds.forEach(id => {
  test(`Buttons regression test - ${id}`, async ({ page }) => {
    // Isolate the section
    await page.goto(`/ide/styleguide?isolateSection=true#${id}`);

    const sampleSection = page.locator(`#${id}`);

    const buttons = sampleSection.locator('button');
    await expect(buttons, `Button section: '${id}'`).not.toHaveCount(0, {
      timeout: 45000,
    });

    const buttonCount = await buttons.count();

    expect(buttonCount, `Button section: '${id}'`).toBeGreaterThan(0);

    for (let j = 0; j < buttonCount; j += 1) {
      const button = buttons.nth(j);

      const { hasTextContent, isDisabled } = await button.evaluate(
        (el: HTMLButtonElement) => ({
          hasTextContent: el.textContent !== '',
          isDisabled: el.hasAttribute('disabled'),
        })
      );

      const isIconOnlyButton =
        id === 'sample-section-buttons-inline' &&
        !isDisabled &&
        !hasTextContent;

      // Focus
      await button.focus();
      await expect(sampleSection).toHaveScreenshot(
        `buttons-focus-section-${id}-${j}${isDisabled ? '-disabled' : ''}.png`
      );

      if (!isDisabled) {
        await button.blur();
      }

      // Hover
      await button.hover();

      if (isIconOnlyButton) {
        await expect(page.locator('.tooltip-content')).toHaveCount(1);
      }

      await expect(sampleSection).toHaveScreenshot(
        `buttons-hover-section-${id}-${j}${isDisabled ? '-disabled' : ''}.png`
      );
      await page.mouse.move(0, 0);

      if (!isDisabled) {
        await button.blur();
      }
    }
  });
});

test('Inputs regression test', async ({ page }) => {
  await page.goto('/ide/styleguide?isolateSection=true#sample-section-inputs');

  const columns = page.locator('#sample-section-inputs .col');

  await expect(columns).toHaveCount(6, { timeout: 45000 });

  // Test focus state for each enabled input
  const columnsCount = await columns.count();
  for (let i = 0; i < columnsCount; i += 1) {
    const column = columns.nth(i);
    const inputs = column.locator('input,select,button');

    const inputsCount = await inputs.count();
    let hiddenOffset = 0;

    for (let j = 0; j < inputsCount; j += 1) {
      const input = inputs.nth(j);

      const [tagName, type, isDisabled, isParentHidden] = await input.evaluate(
        el => [
          el.tagName.toLowerCase(),
          el.getAttribute('type'),
          el.hasAttribute('disabled'),
          el.parentElement?.hasAttribute('hidden') ?? false,
        ]
      );

      // Spectrum Radio component uses the `hidden` attribute of the wrapping
      // label to hide the input. Skip these since they aren't visible.
      if (isParentHidden) {
        hiddenOffset += 1;

        // eslint-disable-next-line no-continue
        continue;
      }

      const label = tagName === 'input' ? type ?? 'text' : tagName;

      await input.focus();

      await expect(column).toHaveScreenshot(
        `inputs-focus-col${i}-row${j - hiddenOffset}-${label}${
          isDisabled ? '-disabled' : ''
        }.png`
      );

      if (!isDisabled) {
        await input.blur();
      }
    }
  }
});

test('Dialog with Picker regression test', async ({ page }) => {
  await page.goto('/ide/styleguide?isolateSection=true#sample-section-dialog');

  const sampleSection = page.locator('#sample-section-dialog');
  await expect(sampleSection).toBeVisible({ timeout: 45000 });

  // Open the popover dialog that contains a Picker
  await sampleSection
    .getByRole('button', { name: 'Open Dialog with Picker' })
    .click();

  // Open the Picker's own overlay. Spectrum Picker renders a hidden native
  // <select> that shares the "Fruit" label with the trigger button, so
  // narrow to the button role. The name contains "Fruit" both before
  // ("Select… Fruit") and after selection ("<value> Fruit").
  const picker = page.getByRole('button', { name: /Fruit/ });
  await expect(picker).toBeVisible();
  await picker.click();

  // The Picker listbox renders in a portal, so screenshot the whole page
  const listbox = page.getByRole('listbox');
  await expect(listbox).toBeVisible();

  await expect(page).toHaveScreenshot('dialog-with-picker-open.png');

  // Select an option to verify the Picker is interactive (i.e. the outer
  // Popper does not dismiss on Picker interaction).
  await listbox.getByRole('option', { name: 'Banana' }).click();
  await expect(listbox).toBeHidden();
  await expect(picker).toContainText('Banana');
});

test.describe('Grid selection mode', () => {
  const sectionId = 'sample-section-grids-selection-mode';

  test.beforeEach(async ({ page }) => {
    await page.goto(`/ide/styleguide?isolateSection=true#${sectionId}`);
    const grid = page.locator(`#${sectionId} canvas.grid-canvas`);
    await expect(grid).toBeVisible({ timeout: 45000 });
    await waitForGrid(grid);
  });

  // The description leaves the selection out when nothing is selected
  [
    {
      mode: 'Multiple',
      clicked: [1],
      extended: [1, 2, 3, 4],
      dragged: [1, 2, 3],
      all: / 1000000000 rows selected\. /,
    },
    {
      mode: 'Single',
      clicked: [1],
      extended: [4],
      dragged: [1],
      all: / 1 row selected\. /,
    },
    {
      mode: 'None',
      clicked: [],
      extended: [],
      dragged: [],
      all: / columns\. Showing /,
    },
  ].forEach(({ mode, clicked, extended, dragged, all }) => {
    test(`${mode} limits which rows the user can select`, async ({ page }) => {
      const section = page.locator(`#${sectionId}`);
      const grid = section.locator('canvas.grid-canvas');
      const radio = section.getByRole('radio', { name: mode });
      await radio.click();
      await expect(radio).toBeChecked();

      await test.step('Click', async () => {
        await clickCell(grid, 1, 1);
        await expect
          .poll(() => getCursorCell(grid))
          .toEqual({ column: 1, row: 1 });
        expect(await getSelectedRows(grid)).toEqual(clicked);
      });

      await test.step('Shift click', async () => {
        await clickCell(grid, 1, 4, { modifiers: ['Shift'] });
        await expect.poll(() => getSelectedRows(grid)).toEqual(extended);
      });

      await test.step('Drag', async () => {
        const start = await getCellLocation(grid, 2, 1);
        const end = await getCellLocation(grid, 2, 3);
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(end.x, end.y, { steps: 4 });
        await page.mouse.up();
        await expect.poll(() => getSelectedRows(grid)).toEqual(dragged);
      });

      await test.step('Select all', async () => {
        await page.keyboard.press('ControlOrMeta+a');
        await expect.poll(() => getGridDescription(grid)).toMatch(all);
      });
    });
  });

  test('Single selects one cell when not selecting whole rows', async ({
    page,
  }) => {
    const section = page.locator(`#${sectionId}`);
    const grid = section.locator('canvas.grid-canvas');
    await section.getByRole('switch', { name: 'Select whole rows' }).click();

    await clickCell(grid, 1, 1);
    await expect
      .poll(() => getSelectedCells(grid))
      .toEqual([{ column: 1, row: 1 }]);

    await clickCell(grid, 3, 4, { modifiers: ['Shift'] });
    await expect
      .poll(() => getSelectedCells(grid))
      .toEqual([{ column: 3, row: 4 }]);
  });

  test('None moves the cursor with the keyboard without selecting', async ({
    page,
  }) => {
    const section = page.locator(`#${sectionId}`);
    const grid = section.locator('canvas.grid-canvas');
    await section.getByRole('radio', { name: 'None' }).click();

    await clickCell(grid, 2, 2);
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => getCursorCell(grid)).toEqual({ column: 2, row: 3 });
    await page.keyboard.press('Tab');
    await expect.poll(() => getCursorCell(grid)).toEqual({ column: 3, row: 3 });
    expect(await getSelectedCells(grid)).toEqual([]);

    // Escape lets keyboard users leave the grid
    await page.keyboard.press('Escape');
    await expect.poll(() => getCursorCell(grid)).toBeNull();
    await expect(grid).toBeFocused();
    // Nothing after the grid takes focus, so go back to the control before it
    await page.keyboard.press('Shift+Tab');
    await expect(
      section.getByRole('switch', { name: 'Editable' })
    ).toBeFocused();
  });
});
