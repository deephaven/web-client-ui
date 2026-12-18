# How to automatically select columns and rows

In addition to customizing the color, you can use a custom theme to change some of the Grid's behavior. All parameters are optional and will fall back to default values if omitted. See [GridTheme](https://github.com/deephaven/web-client-ui/blob/main/packages/grid/src/GridTheme.ts) for full list of properties and default values.

In this example below, we set the `autoSelectColumn` property to `true`, which will automatically select the entire column when you click inside the grid.

```jsx live
function Example() {
  const model = useMemo(() => new MockTreeGridModel(), []);
  const theme = useMemo(() => ({ autoSelectColumn: true }), []);

  return <Grid model={model} theme={theme} />;
}
```

## Limit how much the user can select

Set the `selectionMode` prop to limit selection by mouse and keyboard:

- `multiple` (default) allows any number of cells, rows or columns.
- `single` allows one cell, or one row or column with `autoSelectRow` or `autoSelectColumn`. Every click or key press replaces the selection.
- `none` stops the user from changing the selection. The arrow keys still move the cursor and scroll the grid, and Tab and Enter move it from cell to cell. Escape clears the cursor, so Tab then moves focus out of the grid. On an editable grid the cursor cell is outlined, and editing starts from it: typing and Ctrl+Enter change that cell, and paste fills it with a single value or puts the top-left of a pasted block there.

The mode does not limit selections set in code with `setSelection` or `setSelectedRanges`, and changing the mode does not change the current selection.

```jsx live
function Example() {
  const model = useMemo(() => new MockGridModel(), []);
  const theme = useMemo(() => ({ autoSelectRow: true }), []);

  return <Grid model={model} theme={theme} selectionMode="single" />;
}
```
