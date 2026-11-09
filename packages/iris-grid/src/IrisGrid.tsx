import React, {
  type ChangeEvent,
  Component,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react';
import memoize from 'memoizee';
import classNames from 'classnames';
import { CSSTransition } from 'react-transition-group';
import deepEqual from 'fast-deep-equal';
import Log from '@deephaven/log';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  ContextActions,
  Stack,
  Menu,
  Page,
  Popper,
  ThemeExport,
  Tooltip,
  type ContextAction,
  type PopperOptions,
  type ReferenceObject,
  Button,
  ContextActionUtils,
  type ResolvableContextAction,
  SlideTransition,
} from '@deephaven/components';
import {
  Grid,
  type GridMetrics,
  type GridMouseHandler,
  GridRange,
  type GridRangeIndex,
  GridUtils,
  type GridModel,
  type KeyHandler,
  type ModelIndex,
  type ModelSizeMap,
  type MoveOperation,
  type VisibleIndex,
  type GridState,
  isEditableGridModel,
  type BoundedAxisRange,
  isExpandableGridModel,
  isDeletableGridModel,
  isExpandableColumnGridModel,
  type Selection,
  RangedSelection,
} from '@deephaven/grid';
import {
  dhEye,
  dhFilterFilled,
  dhGraphLineUp,
  dhTriangleDownSquare,
  vsClose,
  vsCloudDownload,
  vsEdit,
  vsFilter,
  vsMenu,
  vsReply,
  vsRuby,
  vsSearch,
  vsSplitHorizontal,
  vsSymbolOperator,
  vsTools,
} from '@deephaven/icons';
import type { dh as DhType } from '@deephaven/jsapi-types';
import {
  DateUtils,
  Formatter,
  FormatterUtils,
  TableUtils,
  type FormattingRule,
  type ReverseType,
  type RowDataMap,
  type SortDirection,
  type DateTimeColumnFormatterOptions,
  type TableColumnFormat,
  type Settings,
  isSortDirection,
  type SortDescriptor,
} from '@deephaven/jsapi-utils';
import {
  assertNotNull,
  copyToClipboard,
  EMPTY_ARRAY,
  EMPTY_MAP,
  Pending,
  PromiseUtils,
  ValidationError,
  getOrThrow,
  type EventT,
} from '@deephaven/utils';
import {
  Type as FilterType,
  type TypeValue as FilterTypeValue,
} from '@deephaven/filters';
import throttle from 'lodash.throttle';
import debounce from 'lodash.debounce';
import clamp from 'lodash.clamp';
import {
  type FormattingRule as SidebarFormattingRule,
  getFormatColumns,
} from './sidebar/conditional-formatting/ConditionalFormattingUtils';
import PendingDataBottomBar from './PendingDataBottomBar';
import IrisGridCopyHandler, { type CopyOperation } from './IrisGridCopyHandler';
import FilterInputField from './FilterInputField';
import {
  CopyCellKeyHandler,
  ClearFilterKeyHandler,
  CopyKeyHandler,
  ReverseKeyHandler,
} from './key-handlers';
import {
  IrisGridCellOverflowMouseHandler,
  IrisGridColumnSelectMouseHandler,
  IrisGridColumnTooltipMouseHandler,
  IrisGridContextMenuHandler,
  IrisGridCopyCellMouseHandler,
  IrisGridDataSelectMouseHandler,
  IrisGridPartitionedTableMouseHandler,
  IrisGridFilterMouseHandler,
  IrisGridRowTreeMouseHandler,
  IrisGridSortMouseHandler,
  IrisGridTokenMouseHandler,
  PendingMouseHandler,
} from './mousehandlers';
import ToastBottomBar from './ToastBottomBar';
import IrisGridMetricCalculator, {
  type IrisGridMetricState,
} from './IrisGridMetricCalculator';
import IrisGridModelUpdater from './IrisGridModelUpdater';
import IrisGridRenderer from './IrisGridRenderer';
import {
  createDefaultIrisGridTheme,
  type IrisGridThemeType,
} from './IrisGridTheme';
import ColumnStatistics from './ColumnStatistics';
import './IrisGrid.scss';
import AdvancedFilterCreator from './AdvancedFilterCreator';
import {
  Aggregations,
  AggregationEdit,
  AggregationUtils,
  ChartBuilder,
  CustomColumnBuilder,
  OptionType,
  RollupRows,
  TableCsvExporter,
  TableSaver,
  VisibilityOrderingBuilder,
  DownloadServiceWorkerUtils,
  type TableOptionsTransform,
} from './sidebar';
import { DEFAULT_REGISTRY, IrisGridContext } from './IrisGridContextProvider';
import IrisGridModel from './IrisGridModel';
import { isKeyedGridModel } from './KeyedGridModel';
import { KeyedSelection, type GetKeyedModel } from './KeyedSelection';
import IrisGridUtils, { DEFAULT_AGGREGATION_SETTINGS } from './IrisGridUtils';
import CrossColumnSearch from './CrossColumnSearch';
import {
  isPartitionedGridModel,
  type PartitionConfig,
  type PartitionedGridModel,
} from './PartitionedGridModel';
import IrisGridPartitionSelector from './IrisGridPartitionSelector';
import SelectDistinctBuilder from './sidebar/SelectDistinctBuilder';
import PluginTableOptionsErrorBoundary from './sidebar/PluginTableOptionsErrorBoundary';
import AdvancedSettingsType from './sidebar/AdvancedSettingsType';
import AdvancedSettingsMenu, {
  type AdvancedSettingsMenuCallback,
} from './sidebar/AdvancedSettingsMenu';
import SHORTCUTS from './IrisGridShortcuts';
import ConditionalFormattingMenu from './sidebar/conditional-formatting/ConditionalFormattingMenu';

import ConditionalFormatEditor from './sidebar/conditional-formatting/ConditionalFormatEditor';
import IrisGridCellOverflowModal from './IrisGridCellOverflowModal';
import GotoRow, { type GotoRowElement } from './GotoRow';
import {
  type Aggregation,
  type AggregationSettings,
} from './sidebar/aggregations/Aggregations';
import { type ChartBuilderSettings } from './sidebar/ChartBuilder';
import type AggregationOperation from './sidebar/aggregations/AggregationOperation';
import { type UIRollupConfig } from './sidebar/RollupRows';
import {
  type Action,
  type AdvancedFilterOptions,
  type ColumnName,
  type InputFilter,
  type IrisGridStateOverride,
  type IrisGridViewState,
  type OperationMap,
  type OptionItem,
  type PendingDataErrorMap,
  type PendingDataMap,
  type PendingOperationDetail,
  type QuickFilterMap,
  type ReadonlyAdvancedFilterMap,
  type ReadonlyAggregationMap,
  type ReadonlyQuickFilterMap,
  type UITotalsTableConfig,
} from './CommonTypes';
import type ColumnHeaderGroup from './ColumnHeaderGroup';
import { isMissingPartitionError } from './MissingPartitionError';
import { NoPastePermissionModal } from './NoPastePermissionModal';
import { isColumnHeaderGroup } from './ColumnHeaderGroup';

const log = Log.module('IrisGrid');

const VIEWPORT_LOADING_DELAY = 500;

const UPDATE_DOWNLOAD_THROTTLE = 500;

const SET_FILTER_DEBOUNCE = 250;

const SEEK_ROW_DEBOUNCE = 250;

const SET_CONDITIONAL_FORMAT_DEBOUNCE = 250;

const UNFORMATTED_DATE_PATTERN = `yyyy-MM-dd'T'HH:mm:ss.SSSSSSSSS z`;

export type FilterData = {
  operator?: FilterTypeValue; // Default behavior treats no operator as equals
  text: string;
  value: unknown;
  startColumnIndex: number;
};

export type FilterMap = Map<
  ColumnName,
  {
    columnType: string | null;
    filterList: FilterData[];
  }
>;

export interface IrisGridContextMenuData {
  model: IrisGridModel;
  value: unknown;
  valueText: string | null;
  column: DhType.Column;
  rowIndex: GridRangeIndex;
  columnIndex: GridRangeIndex;
  modelRow?: GridRangeIndex;
  modelColumn: GridRangeIndex;
  selection?: Selection | null;
}

export type MouseHandlersProp = readonly (
  | GridMouseHandler
  | ((irisGrid: IrisGrid) => GridMouseHandler)
)[];

export type GetMetricCalculatorType = (
  ...args: ConstructorParameters<typeof IrisGridMetricCalculator>
) => IrisGridMetricCalculator;

export interface IrisGridProps {
  children?: React.ReactNode;
  advancedFilters: ReadonlyAdvancedFilterMap;
  advancedSettings: ReadonlyMap<AdvancedSettingsType, boolean>;
  alwaysFetchColumns: readonly ColumnName[];
  isFilterBarShown: boolean;
  applyInputFiltersOnInit: boolean;
  conditionalFormats: readonly SidebarFormattingRule[];
  customColumnFormatMap: ReadonlyMap<ColumnName, FormattingRule>;
  columnAlignmentMap: ReadonlyMap<string, CanvasTextAlign>;
  model: IrisGridModel;
  movedColumns: readonly MoveOperation[];
  movedRows: readonly MoveOperation[];
  inputFilters: readonly InputFilter[];
  customFilters: readonly DhType.FilterCondition[];
  onCreateChart: (settings: ChartBuilderSettings, model: IrisGridModel) => void;
  onColumnSelected: (column: DhType.Column) => void;
  onError: (error: unknown) => void;
  onDataSelected: (index: ModelIndex, map: RowDataMap) => void;
  onStateChange: (irisGridState: IrisGridState, gridState: GridState) => void;
  onAdvancedSettingsChange: AdvancedSettingsMenuCallback;

  /**
   * Pure transform over the default Table Options menu list. Receives
   * the built-in items (already filtered by model availability) and
   * returns the items to actually render. Use it to add, hide,
   * relabel, reorder, or replace entries.
   *
   * Items returned with a `configPage` are rendered by the
   * `default` case of the page switch and isolated inside a small
   * error boundary; items without a `configPage` MUST have a `type`
   * matching an existing `OptionType` enum value, otherwise the
   * existing case arms can't render them.
   *
   * Called inside memoization; the function should be referentially
   * stable and side-effect-free. A throwing transform is logged once
   * and treated as identity for that render.
   */
  transformTableOptions?: TableOptionsTransform;

  /** @deprecated use `partitionConfig` instead */
  partitions?: (string | null)[];
  partitionConfig?: PartitionConfig;
  sorts: readonly SortDescriptor[];
  isSortsControlled: boolean;
  /**
   * Prevents the user from changing the sorts. Applied sorts are still shown.
   * Sorts on columns that are removed (e.g. by a rollup) are still cleared.
   */
  isSortsReadOnly: boolean;
  onSortsChange?: (sorts: readonly SortDescriptor[]) => void;

  /** @deprecated use `reverse` instead */
  reverseType?: ReverseType;
  reverse: boolean;
  quickFilters: ReadonlyQuickFilterMap | null;
  isQuickFiltersControlled: boolean;
  /**
   * Prevents the user from changing the quick filters. Applied quick filters are
   * still shown. Advanced filters and search are not affected. Quick filters on
   * columns that are removed (e.g. by a rollup) are still cleared.
   */
  isQuickFiltersReadOnly: boolean;
  onQuickFiltersChange?: (quickFilters: ReadonlyQuickFilterMap) => void;
  customColumns: readonly ColumnName[];
  selectDistinctColumns: readonly ColumnName[];
  settings?: Settings;
  /**
   * @deprecated Pass `userColumnWidthsByName` instead. The by-index map is
   * lossy across model swaps because column indices change when the model
   * is replaced (e.g. when applying or removing a rollup). Kept for
   * back-compat with consumers that have not migrated.
   */
  userColumnWidths: ReadonlyMap<ModelIndex, number>;
  /**
   * Map of user-set column widths keyed by column name. Source of truth
   * for hidden/manually-sized columns across model swaps and persistence
   * boundaries. Takes precedence over `userColumnWidths` when both are
   * provided.
   */
  userColumnWidthsByName?: ReadonlyMap<ColumnName, number>;
  userRowHeights: ReadonlyMap<ModelIndex, number>;
  /** @deprecated Use onSelectionChange instead. */
  onSelectionChanged?: (gridRanges: readonly GridRange[]) => void;
  /**
   * Called when the selection changes.
   * @param selection The new selection state as a `Selection` object.
   */
  onSelectionChange?: (selection: Selection) => void;
  rollupConfig?: UIRollupConfig;
  aggregationSettings: AggregationSettings;

  isSelectingColumn: boolean;
  isSelectingPartition: boolean;
  isStuckToBottom: boolean;
  isStuckToRight: boolean;

  // eslint-disable-next-line react/no-unused-prop-types
  columnSelectionValidator?: (value: DhType.Column | null) => boolean;
  columnAllowedCursor: string;

  // eslint-disable-next-line react/no-unused-prop-types
  columnNotAllowedCursor: string;

  // eslint-disable-next-line react/no-unused-prop-types
  copyCursor: string;
  name: string;
  onlyFetchVisibleColumns: boolean;

  showSearchBar: boolean;
  searchValue: string;
  selectedSearchColumns?: readonly ColumnName[];
  invertSearchColumns: boolean;

  // eslint-disable-next-line react/no-unused-prop-types
  onContextMenu: (
    data: IrisGridContextMenuData
  ) => readonly ResolvableContextAction[];

  pendingDataMap?: PendingDataMap;
  getDownloadWorker: () => Promise<ServiceWorker>;

  canCopy: boolean;
  canDownloadCsv: boolean;
  frozenColumns: readonly ColumnName[];

  // Theme override for IrisGridTheme
  theme?: Partial<IrisGridThemeType> & Record<string, unknown>;

  canToggleSearch: boolean;

  columnHeaderGroups?: readonly ColumnHeaderGroup[];

  // Optional key and mouse handlers
  keyHandlers: readonly KeyHandler[];
  mouseHandlers: MouseHandlersProp;

  // Pass in a custom renderer to the grid for advanced use cases
  renderer?: IrisGridRenderer;

  density?: 'compact' | 'regular' | 'spacious';

  getMetricCalculator: GetMetricCalculatorType;
}

/**
 * The subset of `IrisGridProps` that overrides how the grid presents its
 * model: theme, canvas renderer, extra mouse handlers, and the metric
 * calculator factory. Hosts that render `<IrisGrid>` on behalf of a plugin
 * (e.g. `GridWidgetPlugin`) accept this as a single passthrough bag so they
 * don't need to know each view concern by name, and plugins build it from
 * their own hooks. Kept as a `Pick` (not `Partial<IrisGridProps>`) so it can
 * never clobber structural props like `model` or `ref`.
 */
export type IrisGridViewProps = Pick<
  IrisGridProps,
  'theme' | 'renderer' | 'mouseHandlers' | 'getMetricCalculator'
>;

export interface IrisGridState {
  isFilterBarShown: boolean;
  isSelectingPartition: boolean;
  focusedFilterBarColumn: number | null;
  metricCalculator: IrisGridMetricCalculator;
  metrics?: GridMetrics;

  partitionConfig?: PartitionConfig;

  // setAdvancedFilter and setQuickFilter mutate the arguments
  // so we want to always use map copies from the state instead of props
  quickFilters: ReadonlyQuickFilterMap;
  advancedFilters: ReadonlyAdvancedFilterMap;
  shownAdvancedFilter: number | null;
  maximizedAdvancedFilter: number | null;
  hoverAdvancedFilter: number | null;

  sorts: readonly SortDescriptor[];
  reverse: boolean;
  customColumns: readonly ColumnName[];
  selectDistinctColumns: readonly ColumnName[];

  // polymorphic selection object; source of truth
  gridSelection: Selection | null;

  // Current ongoing copy operation
  copyOperation: CopyOperation | null;

  // The filter that is currently being applied. Reset after update is received
  loadingText: string | null;
  loadingScrimProgress: number | null;
  loadingSpinnerShown: boolean;
  loadingCancelShown: boolean;
  loadingBlocksGrid: boolean;

  movedColumns: readonly MoveOperation[];
  movedRows: readonly MoveOperation[];

  shownColumnTooltip: number | null;

  formatter: Formatter;
  isMenuShown: boolean;
  customColumnFormatMap: Map<ColumnName, FormattingRule>;

  columnAlignmentMap: Map<string, CanvasTextAlign>;

  conditionalFormats: readonly SidebarFormattingRule[];
  conditionalFormatEditIndex: number | null;
  conditionalFormatPreview?: SidebarFormattingRule;
  conditionalFormatError: string | null;

  // Column user is hovering over for selection
  hoverSelectColumn: GridRangeIndex;

  isTableDownloading: boolean;
  isReady: boolean;
  tableDownloadStatus: string;
  tableDownloadProgress: number;
  tableDownloadEstimatedTime: number | null;

  showSearchBar: boolean;
  searchFilter?: DhType.FilterCondition;
  searchValue: string;
  selectedSearchColumns: readonly ColumnName[];
  invertSearchColumns: boolean;

  rollupConfig?: UIRollupConfig;
  rollupSelectedColumns: readonly ColumnName[];
  aggregationSettings: AggregationSettings;
  selectedAggregation: Aggregation | null;

  openOptions: readonly OptionItem[];

  pendingRowCount: number;
  pendingDataMap: PendingDataMap;
  pendingDataErrors: PendingDataErrorMap;
  pendingSavePromise: Promise<void> | null;
  pendingSaveError: string | null;

  toastMessage: JSX.Element | null;
  frozenColumns: readonly ColumnName[];
  showOverflowModal: boolean;
  showNoPastePermissionModal: boolean;
  noPastePermissionError: string;
  overflowText: string;
  overflowButtonTooltipProps: CSSProperties | null;
  expandCellTooltipProps: CSSProperties | null;
  expandTooltipDisplayValue: string;
  hoverTooltipProps: CSSProperties | null;
  hoverDisplayValue: ReactNode;

  gotoRow: string;
  gotoRowError: string;
  gotoValueError: string;
  isGotoShown: boolean;

  gotoValueSelectedColumnName: ColumnName;
  gotoValueSelectedFilter: FilterTypeValue;
  gotoValueManuallyChanged: boolean;
  gotoValue: string;

  columnHeaderGroups: readonly ColumnHeaderGroup[];
}

class IrisGrid extends Component<IrisGridProps, IrisGridState> {
  static contextType = IrisGridContext;

  // eslint-disable-next-line react/static-property-placement, react/sort-comp
  declare context: React.ContextType<typeof IrisGridContext>;

  static minDebounce = 150;

  static maxDebounce = 500;

  static loadingSpinnerDelay = 800;

  static defaultProps = {
    advancedFilters: EMPTY_MAP,
    advancedSettings: EMPTY_MAP,
    alwaysFetchColumns: EMPTY_ARRAY,
    conditionalFormats: EMPTY_ARRAY,
    customColumnFormatMap: EMPTY_MAP,
    columnAlignmentMap: EMPTY_MAP,
    isFilterBarShown: false,
    applyInputFiltersOnInit: false,
    movedColumns: EMPTY_ARRAY,
    movedRows: EMPTY_ARRAY,
    inputFilters: EMPTY_ARRAY,
    customFilters: EMPTY_ARRAY,
    onCreateChart: undefined,
    onColumnSelected: (): void => undefined,
    onDataSelected: (): void => undefined,
    onError: (): void => undefined,
    onStateChange: (): void => undefined,
    onAdvancedSettingsChange: (): void => undefined,
    partitions: undefined,
    partitionConfig: undefined,
    quickFilters: EMPTY_MAP,
    isQuickFiltersControlled: false,
    isQuickFiltersReadOnly: false,
    onQuickFiltersChange: undefined,
    selectDistinctColumns: EMPTY_ARRAY,
    sorts: EMPTY_ARRAY,
    isSortsControlled: false,
    isSortsReadOnly: false,
    onSortsChange: undefined,
    reverse: false,
    customColumns: EMPTY_ARRAY,
    aggregationSettings: DEFAULT_AGGREGATION_SETTINGS,
    rollupConfig: undefined,
    userColumnWidths: EMPTY_MAP,
    userColumnWidthsByName: undefined,
    userRowHeights: EMPTY_MAP,
    onSelectionChanged: (): void => undefined,
    onSelectionChange: (): void => undefined,
    isSelectingColumn: false,
    isSelectingPartition: false,
    isStuckToBottom: false,
    isStuckToRight: false,
    columnAllowedCursor: 'linker',
    columnNotAllowedCursor: 'linker-not-allowed',
    copyCursor: 'copy',
    name: 'table',
    onlyFetchVisibleColumns: true,
    showSearchBar: false,
    searchValue: '',
    invertSearchColumns: true,
    onContextMenu: (): readonly ResolvableContextAction[] => EMPTY_ARRAY,
    pendingDataMap: EMPTY_MAP,
    getDownloadWorker: DownloadServiceWorkerUtils.getServiceWorker,
    settings: {
      timeZone: 'America/New_York',
      defaultDateTimeFormat: DateUtils.FULL_DATE_FORMAT,
      showTimeZone: false,
      showTSeparator: true,
      truncateNumbersWithPound: false,
      showEmptyStrings: true,
      showNullStrings: true,
      showExtraGroupColumn: true,
      formatter: EMPTY_ARRAY,
    },
    canCopy: true,
    canDownloadCsv: true,
    frozenColumns: undefined,
    // Do not set a default density prop since we need to know if it overrides the global density setting
    density: undefined,
    canToggleSearch: true,
    mouseHandlers: EMPTY_ARRAY,
    keyHandlers: EMPTY_ARRAY,
    getMetricCalculator: (
      ...args: ConstructorParameters<typeof IrisGridMetricCalculator>
    ): IrisGridMetricCalculator => new IrisGridMetricCalculator(...args),
  } satisfies Partial<IrisGridProps>;

  constructor(props: IrisGridProps) {
    super(props);

    this.handleAdvancedFilterChange =
      this.handleAdvancedFilterChange.bind(this);
    this.handleAdvancedFilterSortChange =
      this.handleAdvancedFilterSortChange.bind(this);
    this.handleAdvancedFilterDone = this.handleAdvancedFilterDone.bind(this);
    this.handleAdvancedFilterToggleMaximize =
      this.handleAdvancedFilterToggleMaximize.bind(this);
    this.handleAdvancedMenuOpened = this.handleAdvancedMenuOpened.bind(this);
    this.handleGotoRowOpened = this.handleGotoRowOpened.bind(this);
    this.handleGotoRowClosed = this.handleGotoRowClosed.bind(this);
    this.handleAdvancedMenuClosed = this.handleAdvancedMenuClosed.bind(this);
    this.handleAggregationChange = this.handleAggregationChange.bind(this);
    this.handleAggregationsChange = this.handleAggregationsChange.bind(this);
    this.handleAggregationEdit = this.handleAggregationEdit.bind(this);
    this.handleAnimationLoop = this.handleAnimationLoop.bind(this);
    this.handleAnimationStart = this.handleAnimationStart.bind(this);
    this.handleAnimationEnd = this.handleAnimationEnd.bind(this);
    this.handleChartChange = this.handleChartChange.bind(this);
    this.handleChartCreate = this.handleChartCreate.bind(this);
    this.handleGridError = this.handleGridError.bind(this);
    this.handleFilterBarChange = this.handleFilterBarChange.bind(this);
    this.handleFilterBarDone = this.handleFilterBarDone.bind(this);
    this.handleFilterBarTab = this.handleFilterBarTab.bind(this);
    this.handleCancel = this.handleCancel.bind(this);
    this.handleMenu = this.handleMenu.bind(this);
    this.handleMenuClose = this.handleMenuClose.bind(this);
    this.handleMenuSelect = this.handleMenuSelect.bind(this);
    this.handleMenuBack = this.handleMenuBack.bind(this);
    this.handleRequestFailed = this.handleRequestFailed.bind(this);
    this.handlePending = this.handlePending.bind(this);
    this.handlePendingCleared = this.handlePendingCleared.bind(this);
    this.handleSelectionChanged = this.handleSelectionChanged.bind(this);
    this.handleGridSelectionChange = this.handleGridSelectionChange.bind(this);
    this.handleMovedColumnsChanged = this.handleMovedColumnsChanged.bind(this);
    this.handleHeaderGroupsChanged = this.handleHeaderGroupsChanged.bind(this);
    this.handleUpdate = this.handleUpdate.bind(this);
    this.handleTableChanged = this.handleTableChanged.bind(this);
    this.handleSchemaChanged = this.handleSchemaChanged.bind(this);
    this.handleTooltipRef = this.handleTooltipRef.bind(this);
    this.handleViewChanged = this.handleViewChanged.bind(this);
    this.handleFormatSelection = this.handleFormatSelection.bind(this);
    this.handleColumnAlignmentChange =
      this.handleColumnAlignmentChange.bind(this);
    this.handleConditionalFormatCreate =
      this.handleConditionalFormatCreate.bind(this);
    this.handleConditionalFormatEdit =
      this.handleConditionalFormatEdit.bind(this);
    this.handleConditionalFormatsChange =
      this.handleConditionalFormatsChange.bind(this);
    this.handleConditionalFormatEditorSave =
      this.handleConditionalFormatEditorSave.bind(this);
    this.handleConditionalFormatEditorCancel =
      this.handleConditionalFormatEditorCancel.bind(this);
    this.handleUpdateCustomColumns = this.handleUpdateCustomColumns.bind(this);
    this.handleCustomColumnsChanged =
      this.handleCustomColumnsChanged.bind(this);
    this.handleSelectDistinctChanged =
      this.handleSelectDistinctChanged.bind(this);
    this.handlePendingDataUpdated = this.handlePendingDataUpdated.bind(this);
    this.handleViewportUpdated = this.handleViewportUpdated.bind(this);
    this.handlePendingCommitClicked =
      this.handlePendingCommitClicked.bind(this);
    this.handlePendingDiscardClicked =
      this.handlePendingDiscardClicked.bind(this);
    this.handleGotoRowSelectedRowNumberSubmit =
      this.handleGotoRowSelectedRowNumberSubmit.bind(this);
    this.focusRowInGrid = this.focusRowInGrid.bind(this);
    this.handleDownloadTable = this.handleDownloadTable.bind(this);
    this.handleDownloadTableStart = this.handleDownloadTableStart.bind(this);
    this.handleCancelDownloadTable = this.handleCancelDownloadTable.bind(this);
    this.handleDownloadCanceled = this.handleDownloadCanceled.bind(this);
    this.handleDownloadCompleted = this.handleDownloadCompleted.bind(this);
    this.handlePartitionChange = this.handlePartitionChange.bind(this);
    this.handleColumnVisibilityChanged =
      this.handleColumnVisibilityChanged.bind(this);
    this.handleColumnVisibilityReset =
      this.handleColumnVisibilityReset.bind(this);
    this.handleCrossColumnSearch = this.handleCrossColumnSearch.bind(this);
    this.handleRollupChange = this.handleRollupChange.bind(this);
    this.handleOverflowClose = this.handleOverflowClose.bind(this);
    this.handleCloseNoPastePermissionModal =
      this.handleCloseNoPastePermissionModal.bind(this);
    this.getColumnBoundingRect = this.getColumnBoundingRect.bind(this);
    this.handleGotoRowSelectedRowNumberChanged =
      this.handleGotoRowSelectedRowNumberChanged.bind(this);
    this.handleGotoValueSelectedColumnNameChanged =
      this.handleGotoValueSelectedColumnNameChanged.bind(this);
    this.handleGotoValueSelectedFilterChanged =
      this.handleGotoValueSelectedFilterChanged.bind(this);
    this.handleGotoValueChanged = this.handleGotoValueChanged.bind(this);
    this.handleGotoValueSubmitted = this.handleGotoValueSubmitted.bind(this);
    this.handleViewportUpdated = this.handleViewportUpdated.bind(this);
    this.makeQuickFilter = this.makeQuickFilter.bind(this);
    this.setFilterMap = this.setFilterMap.bind(this);
    this.handleFrozenColumnsChanged =
      this.handleFrozenColumnsChanged.bind(this);

    this.grid = null;
    this.lastLoadedConfig = null;
    this.pending = new Pending();
    this.globalColumnFormats = EMPTY_ARRAY;
    this.decimalFormatOptions = {};
    this.integerFormatOptions = {};
    this.truncateNumbersWithPound = false;
    this.showEmptyStrings = true;
    this.showNullStrings = true;
    this.showExtraGroupColumn = true;

    // When the loading scrim started/when it should extend to the end of the screen.
    this.tableSaver = null;
    this.crossColumnRef = React.createRef();
    this.isAnimating = false;
    this.filterInputRef = React.createRef();

    this.gotoRowRef = React.createRef();

    this.isCopying = false;

    this.toggleFilterBarAction = {
      action: () => this.toggleFilterBar(),
      shortcut: SHORTCUTS.TABLE.TOGGLE_QUICK_FILTER,
    };

    this.toggleSearchBarAction = {
      action: () => this.toggleSearchBar(),
      shortcut: SHORTCUTS.TABLE.TOGGLE_SEARCH,
    };

    this.toggleGotoRowAction = {
      action: () => this.toggleGotoRow(),
      shortcut: SHORTCUTS.TABLE.GOTO_ROW,
    };

    this.discardAction = {
      action: () => {
        const { model } = this.props;
        if (
          isEditableGridModel(model) &&
          model.isEditable &&
          model.pendingDataMap.size > 0
        ) {
          this.discardPending().catch(log.error);
        }
      },
      shortcut: SHORTCUTS.INPUT_TABLE.DISCARD,
    };
    this.commitAction = {
      action: () => {
        const { model } = this.props;
        if (
          isEditableGridModel(model) &&
          model.isEditable &&
          model.pendingDataMap.size > 0 &&
          model.pendingDataErrors.size === 0
        ) {
          this.commitPending().catch(log.error);
        }
      },
      shortcut: SHORTCUTS.INPUT_TABLE.COMMIT,
    };
    this.contextActions = [
      this.toggleFilterBarAction,
      this.toggleSearchBarAction,
      this.toggleGotoRowAction,
      this.discardAction,
      this.commitAction,
    ];

    const {
      aggregationSettings,
      conditionalFormats,
      customColumnFormatMap,
      columnAlignmentMap,
      isFilterBarShown,
      isSelectingPartition,
      partitions,
      partitionConfig,
      model,
      movedColumns: movedColumnsProp,
      movedRows: movedRowsProp,
      rollupConfig,
      userColumnWidths,
      userColumnWidthsByName,
      userRowHeights,
      showSearchBar,
      searchValue,
      selectedSearchColumns,
      invertSearchColumns,
      advancedFilters,
      quickFilters,
      selectDistinctColumns,
      pendingDataMap,
      canCopy,
      frozenColumns,
      columnHeaderGroups,
      getMetricCalculator,
    } = props;

    const { dh } = model;
    const keyHandlers: KeyHandler[] = [
      new CopyCellKeyHandler(this),
      new ReverseKeyHandler(this),
      new ClearFilterKeyHandler(this),
    ];
    const mouseHandlers: MouseHandlersProp = [
      new IrisGridCellOverflowMouseHandler(this),
      new IrisGridRowTreeMouseHandler(this),
      new IrisGridTokenMouseHandler(this),
      new IrisGridColumnSelectMouseHandler(this),
      new IrisGridColumnTooltipMouseHandler(this),
      new IrisGridSortMouseHandler(this),
      new IrisGridFilterMouseHandler(this),
      new IrisGridContextMenuHandler(this, dh),
      new IrisGridDataSelectMouseHandler(this),
      new PendingMouseHandler(this),
      new IrisGridPartitionedTableMouseHandler(this),
      ...(canCopy ? [new IrisGridCopyCellMouseHandler(this)] : []),
    ];
    if (canCopy) {
      keyHandlers.push(new CopyKeyHandler(this));
    }
    const movedColumns =
      movedColumnsProp.length > 0
        ? movedColumnsProp
        : model.initialMovedColumns;
    const movedRows =
      movedRowsProp.length > 0 ? movedRowsProp : model.initialMovedRows;

    const metricCalculator = getMetricCalculator({
      userColumnWidths: new Map(userColumnWidths),
      userColumnWidthsByName:
        userColumnWidthsByName != null
          ? new Map(userColumnWidthsByName)
          : undefined,
      userRowHeights: new Map(userRowHeights),
      movedColumns,
      initialColumnWidths: new Map(
        model?.layoutHints?.hiddenColumns?.map(name => [
          model.getColumnIndexByName(name),
          0,
        ])
      ),
    });
    // Remember the factory we used so `maybeRebuildMetricCalculator` (called
    // from `componentDidUpdate` when the `getMetricCalculator` prop changes)
    // can detect a model-driven swap, e.g. pivot-builder's proxy swapping its
    // inner model.
    this.lastMetricCalculatorFactory = getMetricCalculator;
    const searchColumns = selectedSearchColumns ?? [];
    const searchFilter = CrossColumnSearch.createSearchFilter(
      dh,
      searchValue,
      searchColumns,
      model.columns,
      invertSearchColumns
    );

    this.tableUtils = new TableUtils(dh);

    this.mouseHandlers = mouseHandlers;
    this.keyHandlers = keyHandlers;

    this.state = {
      isFilterBarShown,
      isSelectingPartition,
      focusedFilterBarColumn: null,
      metricCalculator,
      metrics: undefined,

      partitionConfig:
        partitionConfig ??
        (partitions && partitions.length
          ? { partitions, mode: 'partition' }
          : undefined),

      // setAdvancedFilter and setQuickFilter mutate the arguments
      // so we want to always use map copies from the state instead of props
      quickFilters: quickFilters ? new Map(quickFilters) : new Map(),
      advancedFilters: new Map(advancedFilters),
      shownAdvancedFilter: null,
      maximizedAdvancedFilter: null,
      hoverAdvancedFilter: null,
      sorts: [],
      reverse: false,
      customColumns: [],
      selectDistinctColumns,

      gridSelection: null,

      // Current ongoing copy operation
      copyOperation: null,

      // The filter that is currently being applied. Reset after update is received
      loadingText: null,
      loadingScrimProgress: null,
      loadingSpinnerShown: false,
      loadingCancelShown: false,
      loadingBlocksGrid: false,

      movedColumns,
      movedRows,

      shownColumnTooltip: null,

      formatter: new Formatter(dh),
      isMenuShown: false,
      customColumnFormatMap: new Map(customColumnFormatMap),
      columnAlignmentMap: new Map(columnAlignmentMap),

      conditionalFormats,
      conditionalFormatEditIndex: null,
      conditionalFormatPreview: undefined,
      conditionalFormatError: null,

      // Column user is hovering over for selection
      hoverSelectColumn: null,

      isTableDownloading: false,
      isReady: false,
      tableDownloadStatus: '',
      tableDownloadProgress: 0,
      tableDownloadEstimatedTime: 0,

      showSearchBar,
      searchFilter,
      searchValue,
      selectedSearchColumns: searchColumns,
      invertSearchColumns,

      rollupConfig,
      rollupSelectedColumns: [],
      aggregationSettings:
        // Pin aggregations to the top if the grid is editable, so that the bottom is reserved for pending rows
        isEditableGridModel(model) && model.isEditable
          ? { ...aggregationSettings, showOnTop: true }
          : aggregationSettings,
      selectedAggregation: null,

      openOptions: [],

      pendingRowCount: 0,
      pendingDataMap: pendingDataMap ?? new Map(),
      pendingDataErrors: new Map(),
      pendingSavePromise: null,
      pendingSaveError: null,

      toastMessage: null,
      frozenColumns,
      showOverflowModal: false,
      showNoPastePermissionModal: false,
      noPastePermissionError: '',
      overflowText: '',
      overflowButtonTooltipProps: null,
      expandCellTooltipProps: null,
      expandTooltipDisplayValue: 'expand',
      hoverTooltipProps: null,
      hoverDisplayValue: '',
      isGotoShown: false,
      gotoRow: '',
      gotoRowError: '',
      gotoValueError: '',

      gotoValueSelectedColumnName: model.columns[0]?.name ?? '',
      gotoValueSelectedFilter: FilterType.eqIgnoreCase,
      gotoValue: '',
      gotoValueManuallyChanged: false,
      columnHeaderGroups: columnHeaderGroups ?? model.initialColumnHeaderGroups,
    };
  }

  componentDidMount(): void {
    const { model } = this.props;
    this.initState();
    this.startListening(model);
  }

  componentDidUpdate(prevProps: IrisGridProps, prevState: IrisGridState): void {
    const {
      inputFilters,
      isSelectingColumn,
      settings,
      model,
      customFilters,
      quickFilters,
      sorts,
      isQuickFiltersControlled,
      isQuickFiltersReadOnly,
      isSortsControlled,
      getMetricCalculator,
    } = this.props;

    if (model !== prevProps.model) {
      this.stopListening(prevProps.model);
      this.startListening(model);
      this.modelColumns = undefined;
    }

    // The renderer and mouse handlers flow through memoized getters in
    // render(), so a `renderer` / `mouseHandlers` prop change naturally
    // propagates on the next render. The metric calculator, however, lives in
    // component state, so mirror that path when the `getMetricCalculator` prop
    // changes (e.g. the pivot-builder middleware swapping the pivot factory in
    // or out) so the calculator stays in sync. Moved columns are not touched
    // here — a model swap resets them via `handleSchemaChanged`.
    if (getMetricCalculator !== prevProps.getMetricCalculator) {
      this.maybeRebuildMetricCalculator();
    }

    const changedInputFilters =
      inputFilters !== prevProps.inputFilters
        ? inputFilters.filter(
            inputFilter => !prevProps.inputFilters.includes(inputFilter)
          )
        : [];
    if (changedInputFilters.length > 0 && !isQuickFiltersReadOnly) {
      const { advancedSettings } = this.props;
      const replaceExistingFilters =
        advancedSettings.get(
          AdvancedSettingsType.FILTER_CONTROL_CHANGE_CLEARS_ALL_FILTERS
        ) ?? false;
      if (replaceExistingFilters) {
        this.clearGridInputField();
        this.clearCrossColumSearch();
      }
      const isChanged = this.applyInputFilters(
        changedInputFilters,
        replaceExistingFilters
      );
      if (isChanged) {
        this.startLoading('Filtering...', { resetRanges: true });
      }
    }

    if (isSelectingColumn !== prevProps.isSelectingColumn) {
      this.resetColumnSelection();
    }
    if (settings !== prevProps.settings) {
      this.updateFormatterSettings(settings);
    }
    if (customFilters !== prevProps.customFilters) {
      this.startLoading('Filtering...', { resetRanges: true });
    }
    if (
      sorts !== prevProps.sorts ||
      (!prevProps.isSortsControlled && isSortsControlled)
    ) {
      this.updateSorts(sorts);
    }
    if (
      quickFilters !== prevProps.quickFilters ||
      (!prevProps.isQuickFiltersControlled && isQuickFiltersControlled)
    ) {
      this.updateQuickFilters(quickFilters);
    }
    const { loadingScrimStartTime, loadingScrimFinishTime } = this;
    if (loadingScrimStartTime != null && loadingScrimFinishTime != null) {
      window.requestAnimationFrame(() => {
        const now = Date.now();
        const currentTime = now - loadingScrimStartTime;
        const totalTime = loadingScrimFinishTime - loadingScrimStartTime;
        const loadingScrimProgress = Math.min(currentTime / totalTime, 1);
        if (loadingScrimFinishTime < now) {
          this.loadingScrimStartTime = undefined;
          this.loadingScrimFinishTime = undefined;
        }

        this.setState(state => {
          if (state.loadingScrimProgress == null) {
            log.debug2('Ignoring scrim update because loading cancelled.');
            return null;
          }

          return { loadingScrimProgress };
        });
      });
    }

    const { openOptions } = this.state;
    if (openOptions !== prevState.openOptions) {
      const isAggEditType = (option: OptionItem): boolean =>
        option.type === OptionType.AGGREGATION_EDIT;
      if (
        !openOptions.some(isAggEditType) &&
        prevState.openOptions.some(isAggEditType)
      ) {
        this.removeEmptyAggregations();
      }
    }

    this.sendStateChange();
  }

  componentWillUnmount(): void {
    const { model } = this.props;
    this.stopListening(model);
    this.pending.cancel();
    this.updateSearchFilter.cancel();

    if (this.loadingTimer) {
      clearTimeout(this.loadingTimer);
    }
    this.handleDownloadProgressUpdate.cancel();
    if (this.animationFrame !== undefined) {
      cancelAnimationFrame(this.animationFrame);
    }

    this.showViewportLoading.cancel();
  }

  grid: Grid | null;

  // The columns the filters are keyed by while a custom columns change is pending
  private modelColumns?: readonly DhType.Column[];

  lastFocusedFilterBarColumn?: number;

  lastLoadedConfig: Pick<
    IrisGridState,
    | 'advancedFilters'
    | 'aggregationSettings'
    | 'conditionalFormats'
    | 'conditionalFormatEditIndex'
    | 'conditionalFormatPreview'
    | 'customColumns'
    | 'quickFilters'
    | 'reverse'
    | 'rollupConfig'
    | 'searchFilter'
    | 'selectDistinctColumns'
    | 'sorts'
  > | null;

  tooltip?: Tooltip;

  pending: Pending;

  globalColumnFormats?: readonly FormattingRule[];

  dateTimeFormatterOptions?: DateTimeColumnFormatterOptions;

  decimalFormatOptions: { defaultFormatString?: string };

  integerFormatOptions: { defaultFormatString?: string };

  truncateNumbersWithPound: boolean;

  showEmptyStrings: boolean;

  showNullStrings: boolean;

  showExtraGroupColumn: boolean;

  // When the loading scrim started/when it should extend to the end of the screen.
  loadingScrimStartTime?: number;

  loadingScrimFinishTime?: number;

  animationFrame?: number;

  loadingTimer?: ReturnType<typeof setTimeout>;

  tableSaver: TableSaver | null;

  crossColumnRef: React.RefObject<CrossColumnSearch>;

  isAnimating: boolean;

  filterInputRef: React.RefObject<FilterInputField>;

  gotoRowRef: React.RefObject<GotoRowElement>;

  isCopying: boolean;

  toggleFilterBarAction: Action;

  toggleSearchBarAction: Action;

  toggleGotoRowAction: Action;

  discardAction: Action;

  commitAction: Action;

  contextActions: ContextAction[];

  tableUtils: TableUtils;

  keyHandlers: readonly KeyHandler[];

  mouseHandlers: MouseHandlersProp;

  /**
   * The metric calculator factory most recently used to instantiate the
   * calculator currently stored in state. Used by `maybeRebuildMetricCalculator`
   * (called from `componentDidUpdate` when the `getMetricCalculator` prop
   * changes) to detect when a different factory is supplied and rebuild.
   */
  lastMetricCalculatorFactory?: GetMetricCalculatorType;

  slideTransitionRef: React.RefObject<HTMLDivElement> = React.createRef();

  bottomTransitionRef: React.RefObject<HTMLDivElement> = React.createRef();

  get gridWrapper(): HTMLDivElement | null {
    return this.grid?.canvasWrapper.current ?? null;
  }

  getAdvancedMenuOpenedHandler = memoize(
    (column: ModelIndex) => this.handleAdvancedMenuOpened.bind(this, column),
    { max: 100 }
  );

  getAdvancedMenuToggleMaximizeHandler = memoize(
    (column: ModelIndex) =>
      this.handleAdvancedFilterToggleMaximize.bind(this, column),
    { max: 100 }
  );

  /**
   * For keyed models, return a function that creates an empty keyed selection.
   * For non-keyed models, return `undefined` to use the Grid default.
   */
  getCachedCreateEmptySelection = memoize(
    (isKeyed: boolean) =>
      isKeyed
        ? (getModel: () => GridModel): Selection =>
            KeyedSelection.empty(getModel as GetKeyedModel)
        : undefined,
    { max: 1 }
  );

  getCachedAdvancedFilterMenuActions = memoize(
    (
      model: IrisGridModel,
      column: DhType.Column,
      advancedFilterOptions: AdvancedFilterOptions | undefined,
      sortDirection: SortDirection | undefined,
      isSortsReadOnly: boolean,
      formatter: Formatter,
      isMaximized: boolean,
      onToggleMaximize: () => void
    ) => (
      <AdvancedFilterCreator
        model={model}
        column={column}
        onFilterChange={this.handleAdvancedFilterChange}
        onSortChange={this.handleAdvancedFilterSortChange}
        onDone={this.handleAdvancedFilterDone}
        options={advancedFilterOptions}
        sortDirection={sortDirection}
        isSortsReadOnly={isSortsReadOnly}
        formatter={formatter}
        tableUtils={this.tableUtils}
        isMaximized={isMaximized}
        onToggleMaximize={onToggleMaximize}
      />
    ),
    { max: 50 }
  );

  getCachedOptionItems = memoize(
    (
      isChartBuilderAvailable: boolean,
      isCustomColumnsAvailable: boolean,
      isFormatColumnsAvailable: boolean,
      isOrganizeColumnsAvailable: boolean,
      isRollupAvailable: boolean,
      isTotalsAvailable: boolean,
      isSelectDistinctAvailable: boolean,
      isExportAvailable: boolean,
      toggleFilterBarAction: Action,
      toggleSearchBarAction: Action,
      toggleGotoRowAction: Action,
      isFilterBarShown: boolean,
      showSearchBar: boolean,
      canDownloadCsv: boolean,
      canToggleSearch: boolean,
      showGotoRow: boolean,
      hasAdvancedSettings: boolean
    ): readonly OptionItem[] => {
      const optionItems: OptionItem[] = [];
      if (isChartBuilderAvailable) {
        optionItems.push({
          type: OptionType.CHART_BUILDER,
          title: 'Chart Builder',
          icon: dhGraphLineUp,
          order: 100,
        });
      }
      if (isOrganizeColumnsAvailable) {
        optionItems.push({
          type: OptionType.VISIBILITY_ORDERING_BUILDER,
          title: 'Organize Columns',
          icon: dhEye,
          order: 200,
        });
      }
      if (isFormatColumnsAvailable) {
        optionItems.push({
          type: OptionType.CONDITIONAL_FORMATTING,
          title: 'Conditional Formatting',
          icon: vsEdit,
          order: 300,
        });
      }
      if (isCustomColumnsAvailable) {
        optionItems.push({
          type: OptionType.CUSTOM_COLUMN_BUILDER,
          title: 'Custom Columns',
          icon: vsSplitHorizontal,
          order: 400,
        });
      }
      if (isRollupAvailable) {
        optionItems.push({
          type: OptionType.ROLLUP_ROWS,
          title: 'Rollup Rows',
          icon: dhTriangleDownSquare,
          order: 500,
        });
      }
      if (isTotalsAvailable) {
        optionItems.push({
          type: OptionType.AGGREGATIONS,
          title: 'Aggregate Columns',
          icon: vsSymbolOperator,
          order: 600,
        });
      }
      if (isSelectDistinctAvailable) {
        optionItems.push({
          type: OptionType.SELECT_DISTINCT,
          title: 'Select Distinct Values',
          icon: vsRuby,
          order: 700,
        });
      }
      if (isExportAvailable && canDownloadCsv) {
        optionItems.push({
          type: OptionType.TABLE_EXPORTER,
          title: 'Download CSV',
          icon: vsCloudDownload,
          order: 800,
        });
      }
      if (hasAdvancedSettings) {
        optionItems.push({
          type: OptionType.ADVANCED_SETTINGS,
          title: 'Advanced Settings',
          icon: vsTools,
          order: 900,
        });
      }
      optionItems.push({
        type: OptionType.QUICK_FILTERS,
        title: 'Quick Filters',
        subtitle: toggleFilterBarAction.shortcut.getDisplayText(),
        icon: vsFilter,
        isOn: isFilterBarShown,
        onChange: toggleFilterBarAction.action,
        order: 1000,
      });
      if (canToggleSearch) {
        optionItems.push({
          type: OptionType.SEARCH_BAR,
          title: 'Search Bar',
          subtitle: toggleSearchBarAction.shortcut.getDisplayText(),
          icon: vsSearch,
          isOn: showSearchBar,
          onChange: toggleSearchBarAction.action,
          order: 1100,
        });
      }
      optionItems.push({
        type: OptionType.GOTO,
        title: 'Go to',
        subtitle: toggleGotoRowAction.shortcut.getDisplayText(),
        icon: vsReply,
        isOn: showGotoRow,
        onChange: toggleGotoRowAction.action,
        order: 1200,
      });

      return Object.freeze(optionItems);
    },
    { max: 1 }
  );

  /**
   * Apply the `transformTableOptions` transform (if any) to the
   * default option list.
   * Catches exceptions so a buggy plugin can't break the grid, and collapses
   * duplicate `type` entries (last writer wins) before sorting by `order`.
   */
  getCachedTransformedOptionItems = memoize(
    (
      items: readonly OptionItem[],
      transformTableOptions: IrisGridProps['transformTableOptions']
    ): readonly OptionItem[] => {
      if (transformTableOptions == null) {
        return items;
      }
      let transformedItems: readonly OptionItem[];
      try {
        transformedItems = transformTableOptions(items);
      } catch (err) {
        log.error(
          'transformTableOptions threw an error; falling back to defaults.',
          err
        );
        return items;
      }
      // Collapse duplicate `type` entries before sorting. A duplicate `type`
      // would otherwise collide on the `<Menu>` / `<Page>` React key and cause
      // incorrect page reuse. Per the documented composition rule (see the
      // package README), the last writer wins: a later entry — e.g. from a
      // downstream middleware — overrides an earlier one with the same type.
      // `Map.set` keeps the most recent value while preserving the original
      // insertion slot, so an override stays in place unless it changes
      // `order`.
      const byType = new Map<string, OptionItem>();
      transformedItems.forEach(item => {
        byType.set(String(item.type), item);
      });
      // Stably sort by ascending `order`. Items without an `order` sink to
      // the end of the menu (default `Infinity`), while items with an `order`
      // are positioned by their weight. Decorate-sort-undecorate guarantees
      // stability regardless of the engine's sort implementation.
      const sortedItems = [...byType.values()]
        .map((item, index) => ({ item, index }))
        .sort(
          (a, b) =>
            (a.item.order ?? Infinity) - (b.item.order ?? Infinity) ||
            a.index - b.index
        )
        .map(({ item }) => item);
      return Object.freeze(sortedItems);
    },
    { max: 1 }
  );

  getCachedHiddenColumns = memoize(
    (
      metricCalculator: IrisGridMetricCalculator,
      userColumnWidths: ModelSizeMap
    ): readonly ModelIndex[] =>
      IrisGridUtils.getHiddenColumns(
        new Map([...metricCalculator.initialColumnWidths, ...userColumnWidths])
      ),
    { max: 1 }
  );

  getCachedHiddenColumnNames = memoize(
    (
      hiddenColumns: readonly ModelIndex[],
      columns: readonly DhType.Column[]
    ): readonly ColumnName[] =>
      Object.freeze(
        hiddenColumns
          .map(idx => columns[idx]?.name)
          .filter((n): n is ColumnName => n != null)
      ),
    { max: 1 }
  );

  getCachedViewState = memoize(
    (hiddenColumns: readonly ColumnName[]): IrisGridViewState =>
      Object.freeze({ hiddenColumns }),
    { max: 1 }
  );

  getAggregationMap = memoize(
    (
      columns: readonly DhType.Column[],
      aggregations: readonly Aggregation[]
    ): ReadonlyAggregationMap => {
      const aggregationMap = {} as Record<AggregationOperation, string[]>;
      aggregations.forEach(({ operation, selected, invert }) => {
        aggregationMap[operation] = AggregationUtils.getOperationColumnNames(
          columns,
          operation,
          selected,
          invert
        );
      });
      return aggregationMap;
    },
    { max: 1 }
  );

  getOperationMap = memoize(
    (
      columns: readonly DhType.Column[],
      aggregations: readonly Aggregation[]
    ): OperationMap => IrisGridUtils.getOperationMap(columns, aggregations),
    { max: 1 }
  );

  getOperationOrder = memoize(
    (aggregations: readonly Aggregation[]): AggregationOperation[] =>
      IrisGridUtils.getOperationOrder(aggregations),
    { max: 1 }
  );

  getCachedFormatColumns = memoize(
    (
      dh: typeof DhType,
      columns: readonly DhType.Column[],
      rules: readonly SidebarFormattingRule[]
    ) => getFormatColumns(dh, columns, rules),
    { max: 1000 }
  );

  /**
   * Builds formatColumns array based on the provided formatting rules with optional preview
   * @param columns Array of columns
   * @param rulesParam Array of formatting rules
   * @param preview Optional temporary formatting rule for previewing live changes
   * @param editIndex Index in the rulesParam array to replace with the preview, null if preview not applicable
   * @returns Format columns array
   */
  getCachedPreviewFormatColumns = memoize(
    (
      dh: typeof DhType,
      columns: readonly DhType.Column[],
      rulesParam: readonly SidebarFormattingRule[],
      preview?: SidebarFormattingRule,
      editIndex?: number
    ): DhType.CustomColumn[] => {
      log.debug(
        'getCachedPreviewFormatColumns',
        rulesParam,
        preview,
        editIndex
      );
      if (preview !== undefined && editIndex !== undefined) {
        const rules = [...rulesParam];
        rules[editIndex] = preview;
        return this.getCachedFormatColumns(dh, columns, rules);
      }

      return this.getCachedFormatColumns(dh, columns, rulesParam);
    },
    { max: 1 }
  );

  getModelRollupConfig = memoize(
    (
      originalColumns: readonly DhType.Column[],
      config: UIRollupConfig | undefined,
      aggregationSettings: AggregationSettings
    ) =>
      IrisGridUtils.getModelRollupConfig(
        originalColumns,
        config,
        aggregationSettings
      ),
    { max: 1 }
  );

  getModelTotalsConfig = memoize(
    (
      columns: readonly DhType.Column[],
      config: UIRollupConfig | undefined,
      aggregationSettings: AggregationSettings
    ): UITotalsTableConfig | null =>
      IrisGridUtils.getModelTotalsConfig(columns, config, aggregationSettings),
    { max: 1 }
  );

  getCachedStateOverride = memoize(
    (
      model: IrisGridModel,
      theme: IrisGridThemeType,
      hoverSelectColumn: GridRangeIndex,
      isFilterBarShown: boolean,
      isSelectingColumn: boolean,
      loadingScrimProgress: number | null,
      quickFilters: ReadonlyQuickFilterMap,
      advancedFilters: ReadonlyAdvancedFilterMap,
      sorts: readonly SortDescriptor[],
      reverse: boolean,
      rollupConfig: UIRollupConfig | undefined,
      isMenuShown: boolean
    ): IrisGridStateOverride => ({
      model,
      theme,
      hoverSelectColumn,
      isFilterBarShown,
      isSelectingColumn,
      loadingScrimProgress,
      quickFilters,
      advancedFilters,
      sorts,
      reverse,
      rollupConfig,
      isMenuShown,
    }),
    { max: 1 }
  );

  getCachedFilter = memoize(
    (
      customFilters: readonly DhType.FilterCondition[],
      quickFilters: ReadonlyQuickFilterMap,
      advancedFilters: ReadonlyAdvancedFilterMap,
      searchFilter: DhType.FilterCondition | undefined
    ) => [
      ...(customFilters ?? []),
      ...IrisGridUtils.getFiltersFromFilterMap(quickFilters),
      ...IrisGridUtils.getFiltersFromFilterMap(advancedFilters),
      ...(searchFilter !== undefined ? [searchFilter] : []),
    ],
    { max: 1 }
  );

  getCachedTheme = memoize(
    (
      contextTheme: IrisGridThemeType | null,
      theme: Partial<IrisGridThemeType> | undefined,
      isEditable: boolean,
      floatingRowCount: number,
      density: 'compact' | 'regular' | 'spacious'
    ): IrisGridThemeType => {
      // If a theme is available via context, use that as the base theme.
      // If iris-grid is standalone without a context, use the default theme.
      const baseTheme = contextTheme ?? createDefaultIrisGridTheme();

      // We only show the row footers when we have floating rows for aggregations
      const rowFooterWidth =
        floatingRowCount > 0
          ? theme?.rowFooterWidth ?? baseTheme.rowFooterWidth
          : 0;

      const { metricCalculator } = this.state;
      if (metricCalculator != null) {
        metricCalculator.resetCalculatedColumnWidths();
        metricCalculator.resetCalculatedRowHeights();
      }

      let densityTheme = {};
      if (density === 'compact') {
        densityTheme = baseTheme.density.compact;
      } else if (density === 'spacious') {
        densityTheme = baseTheme.density.spacious;
      }

      return {
        ...baseTheme,
        ...densityTheme,
        ...theme,
        autoSelectRow: !isEditable,
        rowFooterWidth,
      };
    },
    { max: 1 }
  );

  getCachedKeyHandlers = memoize(
    (keyHandlers: readonly KeyHandler[]) =>
      [...keyHandlers, ...this.keyHandlers].sort((a, b) => a.order - b.order),
    { max: 1 }
  );

  getKeyHandlers(): readonly KeyHandler[] {
    const { keyHandlers } = this.props;
    return this.getCachedKeyHandlers(keyHandlers);
  }

  getMetricState(): IrisGridMetricState | undefined {
    const gridMetricState = this.grid?.getMetricState();
    if (gridMetricState == null) {
      return undefined;
    }
    const {
      advancedFilters,
      hoverSelectColumn,
      isFilterBarShown,
      isMenuShown,
      loadingScrimProgress,
      quickFilters,
      sorts,
      reverse,
      rollupConfig,
    } = this.state;

    const { model, isSelectingColumn } = this.props;

    return {
      ...gridMetricState,
      ...this.getCachedStateOverride(
        model,
        this.getTheme(),
        hoverSelectColumn,
        isFilterBarShown,
        isSelectingColumn,
        loadingScrimProgress,
        quickFilters,
        advancedFilters,
        sorts,
        reverse,
        rollupConfig,
        isMenuShown
      ),
    };
  }

  getCachedMouseHandlers = memoize(
    (mouseHandlersProp: MouseHandlersProp): readonly GridMouseHandler[] =>
      [...mouseHandlersProp, ...this.mouseHandlers].map(handler =>
        typeof handler === 'function' ? handler(this) : handler
      ),
    { max: 1 }
  );

  getCachedRenderer = memoize(
    (rendererProp?: IrisGridRenderer) => rendererProp ?? new IrisGridRenderer(),
    { max: 1 }
  );

  get renderer(): IrisGridRenderer {
    const { renderer } = this.props;
    return this.getCachedRenderer(renderer);
  }

  getMouseHandlers(): readonly GridMouseHandler[] {
    const { mouseHandlers } = this.props;
    return this.getCachedMouseHandlers(mouseHandlers);
  }

  getValueForCell(
    columnIndex: GridRangeIndex,
    rowIndex: GridRangeIndex,
    rawValue = false
  ): string | unknown {
    const { model } = this.props;
    const { dh } = model;
    const modelColumn = this.getModelColumn(columnIndex);
    const modelRow = this.getModelRow(rowIndex);
    if (rawValue && modelColumn != null && modelRow != null) {
      const value = model.valueForCell(modelColumn, modelRow);
      if (TableUtils.isDateType(model.columns[modelColumn].type)) {
        // The returned value is just a long value, we should return the value formatted as a full date string
        const { formatter } = model;
        return dh.i18n.DateTimeFormat.format(
          UNFORMATTED_DATE_PATTERN,
          value as number | Date | DhType.DateWrapper,
          dh.i18n.TimeZone.getTimeZone(formatter.timeZone)
        );
      }
      return value;
    }
    if (rawValue) {
      return null;
    }
    if (modelColumn != null && modelRow != null) {
      return model.textForCell(modelColumn, modelRow);
    }
    return '';
  }

  /**
   * Get the model column index for the provided visible index
   * @param columnIndex Visible column index
   * @returns Model column index, or null if not found
   */
  getModelColumn(columnIndex: GridRangeIndex): ModelIndex | null | undefined {
    const { metrics } = this.state;
    assertNotNull(metrics);
    const { modelColumns } = metrics;
    if (modelColumns == null) {
      return null;
    }

    if (columnIndex != null && columnIndex < 0) {
      // ColumnBy sources aren't movable, so just return the index directly
      return columnIndex;
    }

    return columnIndex != null ? modelColumns.get(columnIndex) : null;
  }

  getModelRow(rowIndex: GridRangeIndex): ModelIndex | null | undefined {
    const { metrics } = this.state;
    assertNotNull(metrics);
    const { modelRows } = metrics;
    if (modelRows == null) {
      return null;
    }

    return rowIndex != null ? modelRows.get(rowIndex) : null;
  }

  getTheme(): IrisGridThemeType {
    const { model, theme, density } = this.props;
    const { theme: contextTheme, density: contextDensity } = this.context;

    return this.getCachedTheme(
      contextTheme,
      theme,
      (isEditableGridModel(model) && model.isEditable) ?? false,
      model.floatingTopRowCount + model.floatingBottomRowCount,
      density ?? contextDensity
    );
  }

  getVisibleColumn(modelIndex: ModelIndex): VisibleIndex {
    const { movedColumns } = this.state;
    return GridUtils.getVisibleIndex(modelIndex, movedColumns);
  }

  makeQuickFilter(
    column: DhType.Column,
    text: string,
    timeZone: string
  ): DhType.FilterCondition | null {
    try {
      return this.tableUtils.makeQuickFilter(column, text, timeZone);
    } catch (err) {
      log.error('Error creating quick filter', err);
    }
    return null;
  }

  /**
   * Applies the provided input filters as quick filters,
   * and clears any existing quickFilters or advancedFilters on that column
   * @param inputFilters Array of input filters to apply
   * @param replaceExisting If true, new filters will replace the existing ones, instead of merging
   * @returns True if any filters were changed as a result of this operation
   */
  applyInputFilters(
    inputFilters: InputFilter[],
    replaceExisting = false
  ): boolean {
    const { isQuickFiltersReadOnly, model } = this.props;
    if (isQuickFiltersReadOnly) {
      log.debug('Quick filters are read-only, ignoring input filters');
      return false;
    }
    const { advancedFilters, quickFilters } = this.state;
    const newAdvancedFilters = replaceExisting
      ? new Map()
      : new Map(advancedFilters);
    const newQuickFilters = replaceExisting ? new Map() : new Map(quickFilters);

    let didAdvancedFiltersChange = replaceExisting && advancedFilters.size > 0;
    let didQuickFiltersChange = replaceExisting && quickFilters.size > 0;
    inputFilters.forEach(({ name, type, value }) => {
      const modelIndex = model.columns.findIndex(
        ({ name: columnName, type: columnType }) =>
          columnName === name && columnType === type
      );
      if (modelIndex >= 0) {
        didAdvancedFiltersChange =
          newAdvancedFilters.delete(modelIndex) || didAdvancedFiltersChange;
        didQuickFiltersChange =
          this.applyQuickFilter(modelIndex, value, newQuickFilters) ||
          didQuickFiltersChange;
      } else {
        log.error('Unable to find column for inputFilter', name, type, value);
      }
    });
    if (didQuickFiltersChange) {
      this.requestQuickFiltersChange(newQuickFilters);
    }
    if (didAdvancedFiltersChange) {
      this.setState({ advancedFilters: newAdvancedFilters });
    }
    return didQuickFiltersChange || didAdvancedFiltersChange;
  }

  /**
   * Applies a quick filter
   * @param modelIndex The index in the model of the column to set
   * @param value The string value to set to the quick filter
   * @param quickFilters The quick filters map
   * @returns True if the filters have changed because this quick filter was applied
   */
  applyQuickFilter(
    modelIndex: ModelIndex,
    value: string | null,
    quickFilters: QuickFilterMap
  ): boolean {
    const { model } = this.props;
    const { formatter } = model;
    const column = model.columns[modelIndex];

    if (value != null && `${value}`.trim().length > 0) {
      const quickFilter = quickFilters.get(modelIndex);
      if (quickFilter != null) {
        const { text } = quickFilter;
        if (text === value) {
          log.debug2('Ignoring change to existing filter');
          return false;
        }
      }
      quickFilters.set(modelIndex, {
        text: value,
        filter: this.makeQuickFilter(column, value, formatter.timeZone),
      });
      return true;
    }
    return quickFilters.delete(modelIndex);
  }

  setAdvancedFilterMap(advancedFilters: ReadonlyAdvancedFilterMap): void {
    this.setState({ advancedFilters });
  }

  setAdvancedFilter(
    modelIndex: ModelIndex,
    filter: DhType.FilterCondition | null,
    options: AdvancedFilterOptions
  ): void {
    log.debug('Setting advanced filter', modelIndex, filter);

    this.startLoading('Filtering...', { resetRanges: true });

    // React may replay this updater with the same input when a lower priority
    // update is pending. Memoize on the input map so replays return the same
    // reference and the filter is not re-applied to the model.
    const buildAdvancedFilters = memoize(
      (
        advancedFilters: ReadonlyAdvancedFilterMap
      ): ReadonlyAdvancedFilterMap => {
        const newAdvancedFilters = new Map(advancedFilters);
        if (filter == null) {
          newAdvancedFilters.delete(modelIndex);
        } else {
          newAdvancedFilters.set(modelIndex, { filter, options });
        }
        return newAdvancedFilters;
      },
      { max: 1 }
    );
    this.setState(({ advancedFilters }) => ({
      advancedFilters: buildAdvancedFilters(advancedFilters),
    }));
  }

  /**
   * Sets a quick filter against the provided column
   * @param modelIndex The index in the model for the column this filter is applied to
   * @param filter A filter to apply to the column, or null if there was an error
   * @param text The original text the filter was created with
   */
  setQuickFilter(
    modelIndex: ModelIndex,
    filter: DhType.FilterCondition | null,
    text: string
  ): void {
    log.debug('Setting quick filter', modelIndex, filter, text);

    const { isQuickFiltersReadOnly } = this.props;
    if (isQuickFiltersReadOnly) {
      log.debug('Quick filters are read-only, ignoring setQuickFilter');
      return;
    }
    const { quickFilters } = this.state;
    const newQuickFilters = new Map(quickFilters);
    newQuickFilters.set(modelIndex, { filter, text });
    this.requestQuickFiltersChange(newQuickFilters);
  }

  /**
   * Set grid filters based on the filter map
   * @param filterMap Filter map
   */
  setFilterMap(filterMap: FilterMap): void {
    log.debug('setFilterMap', filterMap);

    const { advancedSettings, isQuickFiltersReadOnly } = this.props;
    if (isQuickFiltersReadOnly) {
      log.debug('Quick filters are read-only, ignoring setFilterMap');
      return;
    }
    const clearFiltersOnLinkerFilterUpdate =
      advancedSettings.get(
        AdvancedSettingsType.LINK_CHANGE_CLEARS_ALL_FILTERS
      ) ?? false;
    if (clearFiltersOnLinkerFilterUpdate) {
      this.clearAllFilters();
    }

    const { model } = this.props;
    const { quickFilters } = this.state;
    const newQuickFilters: QuickFilterMap = clearFiltersOnLinkerFilterUpdate
      ? new Map()
      : new Map(quickFilters);
    let didQuickFiltersChange = false;
    filterMap.forEach(({ columnType, filterList }, columnName) => {
      const column = model.columns.find(
        c => c.name === columnName && c.type === columnType
      );
      if (column == null) {
        return;
      }
      const columnIndex = model.getColumnIndexByName(column.name);
      assertNotNull(columnIndex);
      const combinedText = IrisGridUtils.combineFiltersFromList(
        columnType,
        filterList
      );
      if (combinedText.length === 0) {
        didQuickFiltersChange =
          newQuickFilters.delete(columnIndex) || didQuickFiltersChange;
      } else {
        const { formatter } = model;
        newQuickFilters.set(columnIndex, {
          filter: this.makeQuickFilter(
            column,
            combinedText,
            formatter.timeZone
          ),
          text: `${combinedText}`,
        });
        didQuickFiltersChange = true;
      }
    });
    if (didQuickFiltersChange) {
      this.requestQuickFiltersChange(newQuickFilters);
    }
  }

  removeColumnFilter(modelRange: ModelIndex | BoundedAxisRange): void {
    const clearRange: BoundedAxisRange = Array.isArray(modelRange)
      ? modelRange
      : [modelRange, modelRange];
    const { advancedFilters, quickFilters } = this.state;
    const { isQuickFiltersControlled, isQuickFiltersReadOnly } = this.props;
    const newAdvancedFilters = new Map(advancedFilters);
    const newQuickFilters = new Map(quickFilters);
    newAdvancedFilters.forEach((_, column) => {
      if (column >= clearRange[0] && column <= clearRange[1]) {
        newAdvancedFilters.delete(column);
      }
    });
    newQuickFilters.forEach((_, column) => {
      if (column >= clearRange[0] && column <= clearRange[1]) {
        newQuickFilters.delete(column);
      }
    });

    const didAdvancedFiltersChange =
      newAdvancedFilters.size !== advancedFilters.size;
    const didQuickFiltersChange =
      !isQuickFiltersReadOnly && newQuickFilters.size !== quickFilters.size;
    if (didQuickFiltersChange) {
      this.requestQuickFiltersChange(newQuickFilters);
    }
    if (didAdvancedFiltersChange) {
      if (!didQuickFiltersChange || isQuickFiltersControlled) {
        this.startLoading('Filtering...', { resetRanges: true });
      }
      this.setState({ advancedFilters: newAdvancedFilters });
    }
  }

  removeQuickFilter(modelColumn: ModelIndex): void {
    const { isQuickFiltersReadOnly } = this.props;
    if (isQuickFiltersReadOnly) {
      log.debug('Quick filters are read-only, ignoring removeQuickFilter');
      return;
    }
    const { quickFilters } = this.state;
    const newQuickFilters = new Map(quickFilters);
    newQuickFilters.delete(modelColumn);
    this.requestQuickFiltersChange(newQuickFilters);
  }

  /**
   * Clears all quick filters, advanced filters and search. Read-only quick
   * filters are kept unless `force` is set.
   * @param force Also clear quick filters while they are read-only, for changes
   * the user didn't make such as a rollup changing the columns
   */
  clearAllFilters(force = false): void {
    log.debug('Clearing all filters', force);

    const { advancedFilters, quickFilters, searchFilter } = this.state;
    const { isQuickFiltersControlled, isQuickFiltersReadOnly } = this.props;
    const canClearQuickFilters =
      quickFilters.size > 0 && (force || !isQuickFiltersReadOnly);
    if (
      !canClearQuickFilters &&
      advancedFilters.size === 0 &&
      searchFilter === null
    ) {
      return;
    }

    if (canClearQuickFilters) {
      this.requestQuickFiltersChange(EMPTY_MAP);
    }

    const hasOtherFilters = advancedFilters.size > 0 || searchFilter != null;
    if (hasOtherFilters) {
      if (!canClearQuickFilters || isQuickFiltersControlled) {
        this.startLoading('Clearing Filters...', { resetRanges: true });
      }
      this.setState({
        advancedFilters: new Map(),
        searchValue: '',
        searchFilter: undefined,
      });
    }

    if (!isQuickFiltersControlled) {
      this.clearGridInputField();
    }
  }

  clearAllAggregations(): void {
    log.debug('Clearing all aggregations');

    this.setState({ aggregationSettings: DEFAULT_AGGREGATION_SETTINGS });
  }

  clearCrossColumSearch(): void {
    log.debug('Clearing cross-column search');

    this.setState({
      searchValue: '',
      searchFilter: undefined,
    });
  }

  clearGridInputField(): void {
    if (this.filterInputRef.current != null) {
      this.filterInputRef.current.setValue('');
    }
  }

  /**
   * Rebuilds all the current filters. Necessary if something like the time zone has changed.
   */
  rebuildFilters(): void {
    const { model } = this.props;
    const { advancedFilters, quickFilters } = this.state;

    if (advancedFilters.size === 0 && quickFilters.size === 0) {
      log.debug('No filters to rebuild');
      return;
    }

    const { columns, formatter } = model;

    log.debug('Rebuilding filters');

    const newAdvancedFilters = new Map();
    const newQuickFilters = new Map();

    advancedFilters.forEach((value, key) => {
      const { options } = value;
      const column = columns[key];
      const filter = this.tableUtils.makeAdvancedFilter(
        column,
        options,
        formatter.timeZone
      );
      newAdvancedFilters.set(key, {
        options,
        filter,
      });
    });

    quickFilters.forEach((value, key) => {
      const { text } = value;
      const column = columns[key];
      newQuickFilters.set(key, {
        text,
        filter: this.makeQuickFilter(column, text, formatter.timeZone),
      });
    });
    this.startLoading('Rebuilding filters...', { resetRanges: true });
    if (quickFilters.size > 0) {
      this.requestQuickFiltersChange(newQuickFilters);
    }
    this.setState({ advancedFilters: newAdvancedFilters });
  }

  /**
   * Sets the quick and advanced filters, e.g. when applying a filter set.
   * Quick filters are left unchanged while they are read-only.
   * @param filters The filters to set
   * @param filters.quickFilters The quick filters to set
   * @param filters.advancedFilters The advanced filters to set
   */
  setFilters({
    quickFilters,
    advancedFilters,
  }: Pick<IrisGridState, 'quickFilters' | 'advancedFilters'>): void {
    const { isQuickFiltersReadOnly } = this.props;
    if (!isQuickFiltersReadOnly) {
      this.requestQuickFiltersChange(quickFilters);
    }
    this.setState({ advancedFilters });
  }

  updateFormatterSettings(settings?: Settings, forceUpdate = true): void {
    const globalColumnFormats = FormatterUtils.getColumnFormats(settings);
    const dateTimeFormatterOptions =
      FormatterUtils.getDateTimeFormatterOptions(settings);

    const defaultDecimalFormatOptions =
      settings?.defaultDecimalFormatOptions ?? {};
    const defaultIntegerFormatOptions =
      settings?.defaultIntegerFormatOptions ?? {};
    const truncateNumbersWithPound =
      settings?.truncateNumbersWithPound ?? false;

    const showEmptyStrings = settings?.showEmptyStrings ?? true;
    const showNullStrings = settings?.showNullStrings ?? true;
    const showExtraGroupColumn = settings?.showExtraGroupColumn ?? true;

    const isColumnFormatChanged = !deepEqual(
      this.globalColumnFormats,
      globalColumnFormats
    );
    const isDateFormattingChanged = !deepEqual(
      this.dateTimeFormatterOptions,
      dateTimeFormatterOptions
    );
    const isDecimalFormattingChanged = !deepEqual(
      this.decimalFormatOptions,
      settings?.defaultDecimalFormatOptions
    );
    const isIntegerFormattingChanged = !deepEqual(
      this.integerFormatOptions,
      defaultIntegerFormatOptions
    );
    const isTruncateNumbersChanged =
      this.truncateNumbersWithPound !== truncateNumbersWithPound;
    const isShowEmptyStringsChanged =
      this.showEmptyStrings !== showEmptyStrings;
    const isShowNullStringsChanged = this.showNullStrings !== showNullStrings;
    const isShowExtraGroupColumnChanged =
      this.showExtraGroupColumn !== showExtraGroupColumn;

    if (
      isColumnFormatChanged ||
      isDateFormattingChanged ||
      isDecimalFormattingChanged ||
      isIntegerFormattingChanged ||
      isTruncateNumbersChanged ||
      isShowEmptyStringsChanged ||
      isShowNullStringsChanged ||
      isShowExtraGroupColumnChanged
    ) {
      this.globalColumnFormats = globalColumnFormats;
      this.dateTimeFormatterOptions = dateTimeFormatterOptions;
      this.decimalFormatOptions = defaultDecimalFormatOptions;
      this.integerFormatOptions = defaultIntegerFormatOptions;
      this.truncateNumbersWithPound = truncateNumbersWithPound;
      this.showEmptyStrings = showEmptyStrings;
      this.showNullStrings = showNullStrings;
      this.showExtraGroupColumn = showExtraGroupColumn;
      this.updateFormatter({}, forceUpdate);

      if (isDateFormattingChanged && forceUpdate) {
        this.rebuildFilters();
      }
    }
  }

  getAlwaysFetchColumns = memoize(
    (
      alwaysFetchColumns: readonly ColumnName[],
      columns: readonly DhType.Column[],
      movedColumns: readonly MoveOperation[],
      floatingLeftColumnCount: number,
      floatingRightColumnCount: number,
      model: IrisGridModel,
      draggingRange?: BoundedAxisRange
    ): readonly ColumnName[] => {
      const floatingColumns: ColumnName[] = [];

      for (let i = 0; i < floatingLeftColumnCount; i += 1) {
        floatingColumns.push(
          columns[GridUtils.getModelIndex(i, movedColumns)].name
        );
      }

      for (let i = 0; i < floatingRightColumnCount; i += 1) {
        floatingColumns.push(
          columns[GridUtils.getModelIndex(columns.length - 1 - i, movedColumns)]
            .name
        );
      }

      if (draggingRange) {
        for (let i = draggingRange[0]; i <= draggingRange[1]; i += 1) {
          floatingColumns.push(
            columns[GridUtils.getModelIndex(i, movedColumns)].name
          );
        }
      }

      const keyColumnIndices = isKeyedGridModel(model)
        ? model.selectionKeyColumnIndices
        : EMPTY_ARRAY;
      const keyColumns = keyColumnIndices
        .map(i => columns[i]?.name)
        .filter((n): n is ColumnName => n != null);

      const columnSet = new Set([
        ...alwaysFetchColumns,
        ...floatingColumns,
        ...keyColumns,
      ]);

      return Object.freeze([...columnSet]);
    },
    { max: 1 }
  );

  updateFormatter(
    updatedFormats: { customColumnFormatMap?: Map<ColumnName, FormattingRule> },
    forceUpdate = true
  ): void {
    const { customColumnFormatMap } = this.state;
    const { model } = this.props;
    const update = {
      customColumnFormatMap,
      ...updatedFormats,
    };
    const mergedColumnFormats = [
      ...(this.globalColumnFormats ?? []),
      ...update.customColumnFormatMap.values(),
    ];
    const formatter = new Formatter(
      model.dh,
      mergedColumnFormats,
      this.dateTimeFormatterOptions,
      this.decimalFormatOptions,
      this.integerFormatOptions,
      this.truncateNumbersWithPound,
      this.showEmptyStrings,
      this.showNullStrings
    );

    log.debug('updateFormatter', this.globalColumnFormats, mergedColumnFormats);

    this.setState({ ...update, formatter }, () => {
      if (forceUpdate && this.grid) {
        this.grid.forceUpdate();
      }
    });
  }

  initFormatter(): void {
    const { settings } = this.props;
    this.updateFormatterSettings(settings);
  }

  initState(): void {
    const { model } = this.props;
    try {
      if (isPartitionedGridModel(model) && model.isPartitionRequired) {
        this.loadPartitionsTable(model);
      } else {
        this.loadTableState();
      }
    } catch (error) {
      this.handleTableLoadError(error);
    }
  }

  loadTableState(): void {
    const {
      applyInputFiltersOnInit,
      inputFilters,
      sorts,
      model,
      reverse,
      reverseType,
      customColumns,
      searchValue,
      selectedSearchColumns,
      invertSearchColumns,
    } = this.props;

    const searchColumns = selectedSearchColumns ?? [];
    const searchFilter = CrossColumnSearch.createSearchFilter(
      model.dh,
      searchValue,
      searchColumns,
      model.columns,
      invertSearchColumns
    );

    if (applyInputFiltersOnInit) {
      // There may be more than one input filter on the same column with value === '' applied last
      // We don't want to skip it here, so only excluding the ones that were never applied (null)
      const inputFiltersWithValues = inputFilters.filter(
        inputFilter => inputFilter.value != null
      );
      this.applyInputFilters(inputFiltersWithValues);
    }

    this.setState({
      sorts,
      reverse: reverse || reverseType === TableUtils.REVERSE_TYPE.POST_SORT,
      customColumns,
      isReady: true,
      searchFilter,
    });
    this.initFormatter();
  }

  async loadPartitionsTable(model: PartitionedGridModel): Promise<void> {
    try {
      const { partitionConfig } = this.state;
      if (!partitionConfig) {
        this.startLoading('Loading partitions...', {
          loadingCancelShown: false,
          resetRanges: true,
        });
        this.initializePartitionConfig(model);
      }
      this.setState({ isSelectingPartition: true }, this.loadTableState);
    } catch (error) {
      if (!PromiseUtils.isCanceled(error)) {
        this.handleTableLoadError(error);
      }
    }
  }

  /**
   * Initialize the partition config to the default partition.
   */
  async initializePartitionConfig(model: PartitionedGridModel): Promise<void> {
    const keyTable = await this.pending.add(
      model.partitionKeysTable(),
      resolved => resolved.close()
    );
    const { dh } = model;

    const sorts = keyTable.columns.map(column => column.sort().desc());
    keyTable.applySort(sorts);
    keyTable.setViewport(0, 0);

    // We want to wait for the first UPDATED event instead of just getting viewport data here
    // It's possible that the key table does not have any rows of data yet, so just wait until it does have one
    keyTable.addEventListener(
      dh.Table.EVENT_UPDATED,
      (event: DhType.Event<DhType.ViewportData>) => {
        try {
          const { detail: data } = event;
          if (data.rows.length === 0) {
            // We received an update and the table is still empty. Stop showing the loading spinner so we know
            this.stopLoading();
            return;
          }
          const row = data.rows[0];
          const values = keyTable.columns.map(column => row.get(column));
          const newPartition: PartitionConfig = {
            partitions: values,
            mode: model.isPartitionAwareSourceTable ? 'partition' : 'keys',
          };
          keyTable.close();
          this.setState({
            loadingSpinnerShown: false,
            partitionConfig: newPartition,
          });
        } catch (e) {
          keyTable.close();
          log.error('Error getting initial partition config', e);
        }
      }
    );
  }

  /**
   * Selects a partition key from the table based on the provided row index.
   *
   * @param rowIndex The index of the row from which the partition will be selected.
   * @returns A promise that resolves when the partition key has been successfully selected.
   */
  selectPartitionKeyFromTable(rowIndex: GridRangeIndex): void {
    const { model } = this.props;
    assertNotNull(rowIndex);
    if (isPartitionedGridModel(model)) {
      const data = this.getRowDataMap(rowIndex);
      const partitionColumnSet = new Set(
        model.partitionColumns.map(column => column.name)
      );
      const values = Object.entries(data)
        .filter(([key, _]) => partitionColumnSet.has(key))
        .map(([key, columnData]) => columnData.value);
      const newPartition: PartitionConfig = {
        partitions: values,
        mode: 'partition',
      };
      this.setState({
        isSelectingPartition: true,
        partitionConfig: newPartition,
      });
    }
  }

  copyCell(
    columnIndex: GridRangeIndex,
    rowIndex: GridRangeIndex,
    rawValue = false
  ): void {
    const { canCopy } = this.props;
    if (canCopy) {
      const value = String(
        this.getValueForCell(columnIndex, rowIndex, rawValue)
      );
      copyToClipboard(value).catch(e => log.error('Unable to copy cell', e));
    } else {
      log.error('Attempted to copyCell for user without copy permission.');
    }
  }

  copyColumnHeader(columnIndex: GridRangeIndex, columnDepth = 0): void {
    if (columnIndex === null) {
      return;
    }
    const { canCopy } = this.props;
    const { movedColumns } = this.state;

    if (canCopy) {
      const copyOperation = {
        columnIndex,
        columnDepth,
        movedColumns,
      };
      this.setState({ copyOperation });
    } else {
      log.error('Attempted copyColumnHeader for user without copy permission.');
    }
  }

  /**
   * Copy the provided ranges to the clipboard
   * @paramranges The ranges to copy
   * @param includeHeaders Include the headers or not
   * @param formatValues Whether to format values or not
   * @param error Error message if one occurred
   */
  copyRanges(
    ranges: readonly GridRange[],
    includeHeaders = false,
    formatValues = true,
    error?: string
  ): void {
    const { model } = this.props;
    const bounded = GridRange.boundedRanges(
      ranges,
      model.columnCount,
      model.rowCount
    );
    const selection = new RangedSelection(bounded, () => model);
    this.copySelection(selection, includeHeaders, formatValues, error);
  }

  copySelection(
    selection: Selection,
    includeHeaders = false,
    formatValues = true,
    error?: string
  ): void {
    const { canCopy } = this.props;
    const { metricCalculator, movedColumns } = this.state;
    const userColumnWidths = metricCalculator.getUserColumnWidths();

    if (canCopy) {
      // Skip copy while keyed selection is still resolving — selectedKeyValues is empty.
      if (
        selection instanceof KeyedSelection &&
        selection.pendingRanges.length > 0
      ) {
        return;
      }
      const copyOperation = {
        selection,
        includeHeaders,
        formatValues,
        movedColumns,
        userColumnWidths,
        error,
      };
      this.setState({ copyOperation });
    } else {
      log.error('Attempted copySelection for user without copy permission.');
    }
  }

  startLoading(
    loadingText: string,
    {
      resetRanges = false,
      loadingCancelShown = true,
      loadingBlocksGrid = true,
    } = {}
  ): void {
    this.setState({ loadingText, loadingCancelShown, loadingBlocksGrid });

    const theme = this.getTheme();

    if (resetRanges && this.grid) {
      this.grid.clearSelectedRanges();
      this.grid.setViewState({ top: 0 }, true);
    }

    if (this.loadingScrimStartTime == null) {
      const { minScrimTransitionTime, maxScrimTransitionTime } = theme;
      assertNotNull(minScrimTransitionTime);
      assertNotNull(maxScrimTransitionTime);
      const height = this.gridWrapper?.getBoundingClientRect().height ?? 0;
      const scrimTransitionTime = Math.max(
        minScrimTransitionTime,
        Math.min(height / 2, maxScrimTransitionTime)
      );
      this.loadingScrimStartTime = Date.now();
      this.loadingScrimFinishTime =
        this.loadingScrimStartTime + scrimTransitionTime;
      this.setState({
        loadingScrimProgress: 0,
      });
      this.loadingTimer = setTimeout(() => {
        this.setState({
          loadingSpinnerShown: true,
        });
      }, IrisGrid.loadingSpinnerDelay);
    }
  }

  stopLoading(): void {
    this.showViewportLoading.cancel();
    this.loadingScrimStartTime = undefined;
    this.loadingScrimFinishTime = undefined;
    this.setState({
      loadingText: null,
      loadingScrimProgress: null,
      loadingSpinnerShown: false,
      loadingCancelShown: false,
    });

    if (this.loadingTimer != null) {
      clearTimeout(this.loadingTimer);
      this.loadingTimer = undefined;
    }
  }

  /**
   * Rolls back the table state to the last known safe state, or if that's not available then clears all sorts/filters/custom columns.
   */
  rollback(): void {
    if (this.lastLoadedConfig) {
      log.debug('loading last loading config', this.lastLoadedConfig);
      const {
        advancedFilters,
        aggregationSettings,
        conditionalFormats,
        conditionalFormatEditIndex,
        conditionalFormatPreview,
        customColumns,
        quickFilters,
        reverse,
        rollupConfig,
        searchFilter,
        selectDistinctColumns,
        sorts,
      } = this.lastLoadedConfig;

      this.lastLoadedConfig = null;
      this.setState({
        advancedFilters,
        aggregationSettings,
        conditionalFormats,
        conditionalFormatEditIndex,
        conditionalFormatPreview,
        customColumns,
        quickFilters,
        reverse,
        rollupConfig,
        searchFilter,
        selectDistinctColumns,
        sorts,
      });
    } else {
      log.debug('remove all sorts, filters, and custom columns');
      this.setState({
        advancedFilters: new Map(),
        aggregationSettings: DEFAULT_AGGREGATION_SETTINGS,
        conditionalFormats: [],
        conditionalFormatEditIndex: null,
        conditionalFormatPreview: undefined,
        customColumns: [],
        quickFilters: new Map(),
        reverse: false,
        rollupConfig: undefined,
        selectDistinctColumns: [],
        sorts: [],
      });
    }
  }

  /**
   * Check if we can rollback the current state to a safe state.
   * @returns true if there's a previously known safe state or if some of the current state isn't empty.
   */
  canRollback(): boolean {
    return (
      this.lastLoadedConfig != null || !IrisGridUtils.isEmptyConfig(this.state)
    );
  }

  startListening(model: IrisGridModel): void {
    model.addEventListener(IrisGridModel.EVENT.UPDATED, this.handleUpdate);
    model.addEventListener(
      IrisGridModel.EVENT.REQUEST_FAILED,
      this.handleRequestFailed
    );
    model.addEventListener(IrisGridModel.EVENT.PENDING, this.handlePending);
    model.addEventListener(
      IrisGridModel.EVENT.PENDING_CLEARED,
      this.handlePendingCleared
    );
    model.addEventListener(
      IrisGridModel.EVENT.COLUMNS_CHANGED,
      this.handleCustomColumnsChanged
    );
    model.addEventListener(
      IrisGridModel.EVENT.PENDING_DATA_UPDATED,
      this.handlePendingDataUpdated
    );
    model.addEventListener(
      IrisGridModel.EVENT.VIEWPORT_UPDATED,
      this.handleViewportUpdated
    );
    model.addEventListener(
      IrisGridModel.EVENT.TABLE_CHANGED,
      this.handleTableChanged
    );
    model.addEventListener(
      IrisGridModel.EVENT.SCHEMA_CHANGED,
      this.handleSchemaChanged
    );
  }

  stopListening(model: IrisGridModel): void {
    model.removeEventListener(IrisGridModel.EVENT.UPDATED, this.handleUpdate);
    model.removeEventListener(
      IrisGridModel.EVENT.REQUEST_FAILED,
      this.handleRequestFailed
    );
    model.removeEventListener(IrisGridModel.EVENT.PENDING, this.handlePending);
    model.removeEventListener(
      IrisGridModel.EVENT.PENDING_CLEARED,
      this.handlePendingCleared
    );
    model.removeEventListener(
      IrisGridModel.EVENT.COLUMNS_CHANGED,
      this.handleCustomColumnsChanged
    );
    model.removeEventListener(
      IrisGridModel.EVENT.PENDING_DATA_UPDATED,
      this.handlePendingDataUpdated
    );
    model.removeEventListener(
      IrisGridModel.EVENT.VIEWPORT_UPDATED,
      this.handleViewportUpdated
    );
    model.removeEventListener(
      IrisGridModel.EVENT.TABLE_CHANGED,
      this.handleTableChanged
    );
    model.removeEventListener(
      IrisGridModel.EVENT.SCHEMA_CHANGED,
      this.handleSchemaChanged
    );
  }

  focus(): void {
    this.grid?.focus();
  }

  focusFilterBar(column: VisibleIndex): void {
    const { movedColumns } = this.state;
    const { isQuickFiltersReadOnly, model } = this.props;
    const { columnCount } = model;
    const modelColumn = GridUtils.getModelIndex(column, movedColumns);

    if (
      isQuickFiltersReadOnly ||
      column == null ||
      columnCount <= column ||
      !model.isFilterable(modelColumn)
    ) {
      this.setState({ focusedFilterBarColumn: null });
      return;
    }

    const { metricCalculator, metrics } = this.state;
    assertNotNull(metrics);
    const metricState = this.getMetricState();
    assertNotNull(metricState);

    const scrollColumn = metricCalculator.getScrollLeftForColumn(
      column,
      metricState,
      metrics
    );

    if (scrollColumn != null) {
      this.grid?.setViewState({ left: scrollColumn, leftOffset: 0 }, true);
    }

    this.lastFocusedFilterBarColumn = column;
    this.setState({ focusedFilterBarColumn: column, isFilterBarShown: true });
  }

  hideColumnByVisibleIndex(columnVisibleIndex: VisibleIndex): void {
    const { metricCalculator, movedColumns } = this.state;
    metricCalculator.setColumnWidth(
      GridUtils.getModelIndex(columnVisibleIndex, movedColumns),
      0
    );

    this.grid?.forceUpdate();
  }

  freezeColumnByColumnName(columnName: ColumnName): void {
    const { frozenColumns, movedColumns } = this.state;
    const { model } = this.props;
    log.debug2('freezing column', columnName);

    const allFrozenColumns =
      frozenColumns == null
        ? new Set(model.frozenColumns)
        : new Set(frozenColumns);

    allFrozenColumns.add(columnName);

    const modelIndex = model.getColumnIndexByName(columnName);
    assertNotNull(modelIndex);
    const visibleIndex = GridUtils.getVisibleIndex(modelIndex, movedColumns);
    const newMovedColumns = GridUtils.moveItem(
      visibleIndex,
      allFrozenColumns.size - 1,
      movedColumns
    );

    this.setState({
      frozenColumns: [...allFrozenColumns],
      movedColumns: newMovedColumns,
    });
  }

  unFreezeColumnByColumnName(columnName: ColumnName): void {
    const { frozenColumns, movedColumns } = this.state;
    const { model } = this.props;
    log.debug2('unfreezing column', columnName);

    const allFrozenColumns =
      frozenColumns == null
        ? new Set(model.frozenColumns)
        : new Set(frozenColumns);

    allFrozenColumns.delete(columnName);

    const modelIndex = model.getColumnIndexByName(columnName);
    assertNotNull(modelIndex);
    const visibleIndex = GridUtils.getVisibleIndex(modelIndex, movedColumns);

    // Move to after remaining frozen columns and front columns
    const newMovedColumns = GridUtils.moveItem(
      visibleIndex,
      allFrozenColumns.size + model.frontColumns.length,
      movedColumns
    );

    this.setState({
      frozenColumns: [...allFrozenColumns],
      movedColumns: newMovedColumns,
    });
  }

  /**
   * Updates the entire list of frozen columns.
   * Used by VisibilityOrderingBuilder.
   * @param frozenColumns The new list of frozen columns
   */
  handleFrozenColumnsChanged(frozenColumns: readonly ColumnName[]): void {
    this.setState({ frozenColumns });
  }

  toggleExpandColumn(
    modelIndex: ModelIndex,
    expandDescendants?: boolean
  ): void {
    log.debug2('Toggle expand column', modelIndex);
    const { model } = this.props;
    if (isExpandableColumnGridModel(model) && model.hasExpandableColumns) {
      model.setColumnExpanded(
        modelIndex,
        !model.isColumnExpanded(modelIndex),
        expandDescendants
      );
    }
  }

  expandAllColumns(): void {
    log.debug2('Expand all columns');
    const { model } = this.props;
    if (
      isExpandableColumnGridModel(model) &&
      model.isExpandAllColumnsAvailable
    ) {
      model.expandAllColumns();
    }
  }

  collapseAllColumns(): void {
    log.debug2('Collapse all columns');
    const { model } = this.props;
    if (
      isExpandableColumnGridModel(model) &&
      model.isExpandAllColumnsAvailable
    ) {
      model.collapseAllColumns();
    }
  }

  handleColumnVisibilityChanged(
    modelIndexes: readonly ModelIndex[],
    isVisible: boolean
  ): void {
    const { metricCalculator, metrics } = this.state;
    assertNotNull(metrics);
    if (isVisible) {
      modelIndexes.forEach(modelIndex => {
        const defaultWidth =
          metricCalculator.initialColumnWidths.get(modelIndex);
        const calculatedWidth = metrics.calculatedColumnWidths.get(modelIndex);

        // If we haven't scrolled to the column, the calculated width will be undefined.
        // This means the function was triggered by the visibility ordering menu,
        // so just reset the column width to default.
        if (defaultWidth !== calculatedWidth && calculatedWidth != null) {
          metricCalculator.setColumnWidth(modelIndex, calculatedWidth);
        } else {
          metricCalculator.resetColumnWidth(modelIndex);
        }
      });
    } else {
      modelIndexes.forEach(modelIndex => {
        metricCalculator.setColumnWidth(modelIndex, 0);
      });
    }
    this.grid?.forceUpdate();
  }

  handleColumnVisibilityReset(): void {
    const { metricCalculator } = this.state;
    const { model } = this.props;
    metricCalculator.resetAllColumnWidths();
    this.handleMovedColumnsChanged(model.initialMovedColumns);
    this.handleHeaderGroupsChanged(model.initialColumnHeaderGroups);
    this.setState({
      frozenColumns: model.layoutHints?.frozenColumns ?? EMPTY_ARRAY,
    });
  }

  handleCrossColumnSearch(
    searchValue: string,
    selectedSearchColumns: readonly ColumnName[],
    invertSearchColumns: boolean
  ): void {
    const { model } = this.props;
    this.startLoading('Searching...');

    this.updateSearchFilter(
      searchValue,
      selectedSearchColumns,
      model.columns,
      invertSearchColumns
    );

    this.setState({
      searchValue,
      selectedSearchColumns,
      invertSearchColumns,
    });
  }

  updateSearchFilter = debounce(
    (
      searchValue: string,
      selectedSearchColumns: readonly ColumnName[],
      columns: readonly DhType.Column[],
      invertSearchColumns: boolean
    ): void => {
      const { model } = this.props;
      const searchFilter = CrossColumnSearch.createSearchFilter(
        model.dh,
        searchValue,
        selectedSearchColumns,
        columns,
        invertSearchColumns
      );
      this.setState({ searchFilter });
    },
    SET_FILTER_DEBOUNCE
  );

  handleAnimationLoop(): void {
    this.grid?.updateCanvas();

    if (this.isAnimating) {
      this.animationFrame = requestAnimationFrame(this.handleAnimationLoop);
    }
  }

  handleAnimationStart(): void {
    log.debug2('handleAnimationStart');

    this.isAnimating = true;

    this.animationFrame = requestAnimationFrame(this.handleAnimationLoop);
  }

  handleAnimationEnd(): void {
    log.debug2('handleAnimationEnd');

    this.isAnimating = false;
  }

  handlePartitionChange(partitionConfig: PartitionConfig): void {
    this.startLoading('Partitioning...');
    const { partitionConfig: prevConfig } = this.state;
    if (prevConfig !== partitionConfig) {
      this.setState({ partitionConfig });
    }
  }

  handleTableLoadError(error: unknown): void {
    if (PromiseUtils.isCanceled(error)) {
      return;
    }

    log.error(error);

    const { onError } = this.props;
    onError(error);
  }

  handleViewportUpdated(): void {
    const { model } = this.props;
    const { loadingText, loadingSpinnerShown } = this.state;
    const loadingMessage = 'Waiting for viewport...';

    // pending and no timer already exists
    if (model.isViewportPending && !loadingSpinnerShown) {
      this.showViewportLoading();
    } else if (loadingText === loadingMessage && !model.isViewportPending) {
      // extra conditions because timeout might get cleared by update
      this.stopLoading();
    }
  }

  showViewportLoading = throttle(
    (): void => {
      const { model } = this.props;
      const { loadingSpinnerShown } = this.state;
      if (model.isViewportPending && !loadingSpinnerShown) {
        // We only want to show the viewport loading if the viewport is still loading
        // and we're not already showing a loader for something else
        this.startLoading('Waiting for viewport...', {
          loadingCancelShown: false,
          loadingBlocksGrid: false,
        });
      }
    },
    VIEWPORT_LOADING_DELAY,
    { leading: false, trailing: true }
  );

  showAllColumns(): void {
    const { metricCalculator } = this.state;
    const userColumnWidths = metricCalculator.getUserColumnWidths();
    const entries = [...userColumnWidths.entries()];
    for (let i = 0; i < entries.length; i += 1) {
      const [modelIndex, columnWidth] = entries[i];
      if (columnWidth === 0) {
        metricCalculator.resetColumnWidth(modelIndex);
      }
    }
    this.grid?.forceUpdate();
  }

  /**
   * Updates grid metrics after model columns have changed
   * to keep Grid and IrisGrid metrics in sync since metrics are stored in both places.
   */
  updateMetrics(): void {
    this.setState({
      metrics: this.grid?.updateMetrics(),
    });
  }

  toggleSort(columnIndex: VisibleIndex, addToExisting: boolean): void {
    log.info('Toggling sort for column', columnIndex);

    const { isSortsReadOnly, model } = this.props;
    if (isSortsReadOnly) {
      log.debug('Sorts are read-only, ignoring toggleSort');
      return;
    }
    const modelColumn = this.getModelColumn(columnIndex);
    assertNotNull(modelColumn);
    if (model.isColumnSortable(columnIndex)) {
      const { sorts: currentSorts } = this.state;
      const sorts = TableUtils.toggleSortForColumn(
        currentSorts,
        model.columns,
        modelColumn,
        addToExisting
      );

      this.requestSortsChange(sorts);
    } else {
      log.debug('Column type was not sortable', model.columns[columnIndex]);
    }
  }

  updateSorts(sorts: readonly SortDescriptor[]): void {
    this.startLoading('Sorting...');
    this.setState({ sorts });
    this.grid?.forceUpdate();
  }

  /**
   * Reports a sort change through `onSortsChange`, and applies it unless sorts
   * are controlled. Does not check `isSortsReadOnly`; user actions check it
   * before calling this.
   * @param sorts The new sorts
   */
  requestSortsChange(sorts: readonly SortDescriptor[]): void {
    const { isSortsControlled, onSortsChange } = this.props;
    onSortsChange?.(sorts);
    if (!isSortsControlled) {
      this.updateSorts(sorts);
    }
  }

  updateQuickFilters(quickFilters: ReadonlyQuickFilterMap | null): void {
    const { quickFilters: currentQuickFilters } = this.state;
    if (quickFilters == null) {
      if (currentQuickFilters.size === 0) {
        return;
      }
    } else if (quickFilters === currentQuickFilters) {
      return;
    }

    this.startLoading('Filtering...', { resetRanges: true });
    this.setState({ quickFilters: quickFilters ?? EMPTY_MAP });
    this.grid?.forceUpdate();
  }

  /**
   * Reports a quick filter change through `onQuickFiltersChange`, and applies it
   * unless quick filters are controlled. Does not check `isQuickFiltersReadOnly`;
   * user actions check it before calling this.
   * @param quickFilters The new quick filters
   */
  requestQuickFiltersChange(quickFilters: ReadonlyQuickFilterMap): void {
    const { isQuickFiltersControlled, onQuickFiltersChange } = this.props;
    onQuickFiltersChange?.(quickFilters);
    if (!isQuickFiltersControlled) {
      this.updateQuickFilters(quickFilters);
    }
  }

  sortColumn(
    modelColumn: ModelIndex,
    direction: SortDirection = TableUtils.sortDirection.none,
    isAbs = false,
    addToExisting = false
  ): void {
    assertNotNull(modelColumn);
    const { isSortsReadOnly, model } = this.props;
    if (isSortsReadOnly) {
      log.debug('Sorts are read-only, ignoring sortColumn');
      return;
    }
    const sorts = TableUtils.sortColumn(
      model.sort,
      model.columns,
      modelColumn,
      direction,
      isAbs,
      addToExisting
    );
    this.requestSortsChange(sorts);
  }

  reverse(reverse: boolean): void {
    this.startLoading('Reversing...');
    this.setState({ reverse });
    this.grid?.forceUpdate();
  }

  isReversible(): boolean {
    const { model } = this.props;
    return model.isReversible;
  }

  toggleFilterBar(focusIndex = this.lastFocusedFilterBarColumn): void {
    let { isFilterBarShown } = this.state;
    isFilterBarShown = !isFilterBarShown;
    this.setState({ isFilterBarShown });

    if (isFilterBarShown) {
      if (focusIndex != null) {
        this.focusFilterBar(focusIndex);
      } else {
        let columnIndex = 0;
        const { model } = this.props;
        const { columnCount } = model;
        for (let i = 0; i < columnCount; i += 1) {
          const modelColumn = this.getModelColumn(i);
          if (modelColumn != null) {
            const column = model.columns[modelColumn];
            if (column != null && TableUtils.isTextType(column.type)) {
              columnIndex = i;
              break;
            }
          }
        }
        this.focusFilterBar(columnIndex);
      }
    } else {
      this.grid?.focus();
    }
  }

  isTableSearchAvailable(): boolean {
    const { model, canToggleSearch } = this.props;
    const { dh } = model;
    const searchDisplayMode = model?.layoutHints?.searchDisplayMode;

    if (searchDisplayMode === dh.SearchDisplayMode?.SEARCH_DISPLAY_HIDE) {
      return false;
    }
    if (searchDisplayMode === dh.SearchDisplayMode?.SEARCH_DISPLAY_SHOW) {
      return true;
    }

    return canToggleSearch;
  }

  toggleSearchBar(): void {
    const { showSearchBar } = this.state;
    if (!this.isTableSearchAvailable()) {
      return;
    }

    const update = !showSearchBar;
    this.setState(
      {
        showSearchBar: update,
      },
      () => {
        if (update && this.crossColumnRef?.current) {
          this.crossColumnRef?.current.focus();
        } else {
          this.grid?.focus();
        }
      }
    );
  }

  toggleGotoRow(row = '', value = '', columnName = ''): void {
    const { isGotoShown } = this.state;
    if (row || value) {
      // if invoked with a row, keep open instead of toggle
      this.setState({
        isGotoShown: true,
        gotoValue: value,
        gotoValueSelectedColumnName: columnName,
        gotoRowError: '',
        gotoValueError: '',
        gotoValueManuallyChanged: false,
      });
      this.focusRowInGrid(row);
      this.gotoRowRef.current?.focus();
      return;
    }

    const cursorRow = this.grid?.state.selection.cursorRow;
    const cursorColumn = this.grid?.state.selection.cursorColumn;

    if (cursorRow == null || cursorColumn == null) {
      // if a cell is not selected / grid is not rendered
      this.setState({
        isGotoShown: !isGotoShown,
        gotoRow: '',
        gotoValue: '',
        gotoRowError: '',
        gotoValueError: '',
        gotoValueManuallyChanged: false,
      });
      return;
    }
    // if a row is selected
    const { model } = this.props;
    const { name } = model.columns[cursorColumn];

    // Use raw value (same as Copy Cell Unformatted) to preserve full precision and timezone
    const text = String(this.getValueForCell(cursorColumn, cursorRow, true));
    this.setState({
      isGotoShown: !isGotoShown,
      gotoRow: `${cursorRow + 1}`,
      gotoValue: text,
      gotoValueSelectedColumnName: name,
      gotoRowError: '',
      gotoValueError: '',
      gotoValueManuallyChanged: false,
    });
  }

  async commitPending(): Promise<void> {
    const { model } = this.props;
    if (!isEditableGridModel(model) || !model.isEditable) {
      throw new Error('Cannot save, table is not editable');
    }

    const { pendingSavePromise } = this.state;
    if (pendingSavePromise != null) {
      throw new Error('Save already in progress');
    }

    const containsGridCellInputField =
      document?.activeElement?.classList.contains('grid-cell-input-field');
    if (containsGridCellInputField != null && containsGridCellInputField) {
      if (
        document.activeElement != null &&
        document.activeElement.classList.contains('error')
      ) {
        throw new ValidationError('Current input is invalid');
      }

      // Focus the grid again to commit any pending input changes
      this.grid?.focus();
    }

    const newPendingSavePromise = this.pending
      .add(model.commitPending())
      .then(() => {
        this.setState({ pendingSaveError: null, pendingSavePromise: null });
      })
      .catch(err => {
        if (!PromiseUtils.isCanceled(err)) {
          this.setState({ pendingSaveError: err, pendingSavePromise: null });
        }
      });
    this.setState({ pendingSavePromise: newPendingSavePromise });
    return newPendingSavePromise;
  }

  async discardPending(): Promise<void> {
    const { pendingSavePromise } = this.state;
    if (pendingSavePromise != null) {
      throw new Error('Cannot cancel a save in progress');
    }

    this.setState({
      pendingSavePromise: null,
      pendingSaveError: null,
      pendingDataMap: new Map(),
      pendingDataErrors: new Map(),
    });
  }

  /**
   * Select the passed in column and notify listener
   * @param column The column in this table to link
   */
  selectColumn(column: DhType.Column): void {
    const { onColumnSelected } = this.props;
    onColumnSelected(column);
  }

  /**
   * Get the row data map for a given row and notifies the listener
   */
  selectData(columnIndex: ModelIndex, rowIndex: ModelIndex): void {
    const dataMap = this.getRowDataMap(rowIndex);
    const { onDataSelected } = this.props;
    onDataSelected(rowIndex, dataMap);
  }

  /**
   * Get the data map for the given row
   * @param rowIndex Row to get the data map for
   * @returns Data map for the row
   */
  getRowDataMap(rowIndex: ModelIndex): RowDataMap {
    const { model } = this.props;
    const { columns, groupedColumns } = model;
    const dataMap: RowDataMap = {};
    for (let i = 0; i < columns.length; i += 1) {
      const column = columns[i];
      const { name, type } = column;
      const value = model.valueForCell(i, rowIndex);
      const text = model.textForCell(i, rowIndex);
      const visibleIndex = this.getVisibleColumn(i);
      const isExpandable =
        isExpandableGridModel(model) && model.isRowExpandable(rowIndex);
      const isGrouped = groupedColumns.find(c => c.name === name) != null;
      dataMap[name] = {
        value,
        text,
        type,
        isGrouped,
        isExpandable,
        visibleIndex,
      };
    }
    return dataMap;
  }

  handleAdvancedFilterChange(
    column: DhType.Column,
    filter: DhType.FilterCondition | null,
    options: AdvancedFilterOptions
  ): void {
    const { model } = this.props;
    const index = model.getColumnIndexByName(column.name);
    assertNotNull(index);
    this.setAdvancedFilter(index, filter, options);
  }

  handleAdvancedFilterSortChange(
    column: DhType.Column,
    direction: SortDirection,
    addToExisting = false
  ): void {
    const { isSortsReadOnly, model } = this.props;
    if (isSortsReadOnly) {
      log.debug('Sorts are read-only, ignoring advanced filter sort change');
      return;
    }
    const columnIndex = model.getColumnIndexByName(column.name);
    assertNotNull(columnIndex);
    const columnName = model.columns[columnIndex].name;
    const oldSort = TableUtils.getSortForColumn(model.sort, columnName);
    let newSort = null;

    if (oldSort == null || oldSort.direction !== direction) {
      if (direction === TableUtils.sortDirection.descending) {
        newSort = column.sort().desc();
      } else {
        newSort = column.sort().asc();
      }
    }

    const sorts = TableUtils.setSortForColumn(
      model.sort,
      columnName,
      newSort,
      addToExisting
    );
    log.info('Setting table sorts', sorts);

    this.requestSortsChange(sorts);
  }

  handleAdvancedFilterDone(): void {
    this.grid?.focus();
  }

  handleAdvancedFilterToggleMaximize(column: GridRangeIndex): void {
    this.setState(({ maximizedAdvancedFilter }) => ({
      maximizedAdvancedFilter:
        maximizedAdvancedFilter === column ? null : column,
    }));
  }

  handleAdvancedMenuOpened(column: GridRangeIndex): void {
    this.setState({
      shownAdvancedFilter: column,
      maximizedAdvancedFilter: null,
    });
  }

  handleGotoRowOpened(): void {
    this.setState({ isGotoShown: true, gotoValueManuallyChanged: false });
  }

  handleGotoRowClosed(): void {
    this.setState({ isGotoShown: false, gotoValueManuallyChanged: false });
  }

  handleAdvancedMenuClosed(columnIndex: number): void {
    const { focusedFilterBarColumn, isFilterBarShown } = this.state;
    if (
      isFilterBarShown &&
      focusedFilterBarColumn === columnIndex &&
      this.filterInputRef?.current !== null
    ) {
      this.filterInputRef?.current.focus();
      this.setState({
        shownAdvancedFilter: null,
        maximizedAdvancedFilter: null,
      });
    } else {
      this.setState({
        focusedFilterBarColumn: null,
        shownAdvancedFilter: null,
        maximizedAdvancedFilter: null,
      });
    }
  }

  handleCancel(): void {
    this.rollback();
  }

  // eslint-disable-next-line class-methods-use-this
  handleChartChange(): void {
    // TODO: IDS-4242 Update Chart Preview
  }

  handleChartCreate(settings: ChartBuilderSettings): void {
    const { model, onCreateChart } = this.props;
    onCreateChart(settings, model);
  }

  handleGridError(error?: Error): void {
    log.warn('Grid Error', error);
    this.setState({
      toastMessage: <div className="error-message">{`${error}`}</div>,
    });
  }

  handleFilterBarChange(value: string): void {
    const { isQuickFiltersReadOnly } = this.props;
    if (isQuickFiltersReadOnly) {
      log.debug('Quick filters are read-only, ignoring filter bar change');
      return;
    }
    const { focusedFilterBarColumn, quickFilters } = this.state;
    const newQuickFilters = new Map(quickFilters);
    if (focusedFilterBarColumn != null) {
      const modelIndex = this.getModelColumn(focusedFilterBarColumn);
      assertNotNull(modelIndex);
      this.applyQuickFilter(modelIndex, value, newQuickFilters);
    }
    this.requestQuickFiltersChange(newQuickFilters);
  }

  handleFilterBarDone(setGridFocus = true, defocusInput = true): void {
    if (setGridFocus) {
      this.grid?.focus();
    }
    if (defocusInput) {
      this.setState({ focusedFilterBarColumn: null });
    }
  }

  handleFilterBarTab(backward: boolean): void {
    const { focusedFilterBarColumn } = this.state;
    assertNotNull(focusedFilterBarColumn);
    if (backward) {
      this.focusFilterBar(focusedFilterBarColumn - 1);
    } else {
      this.focusFilterBar(focusedFilterBarColumn + 1);
    }
  }

  handleFormatSelection(
    modelIndex: ModelIndex,
    selectedFormat: TableColumnFormat | null
  ): void {
    const { model } = this.props;
    const column = model.columns[modelIndex];
    const { customColumnFormatMap: prevCustomColumnFormatMap } = this.state;
    const customColumnFormatMap = new Map(prevCustomColumnFormatMap);

    if (selectedFormat != null) {
      const normalizedType = TableUtils.getNormalizedType(column.type);
      assertNotNull(normalizedType);
      const columnFormattingRule = Formatter.makeColumnFormattingRule(
        normalizedType,
        column.name,
        selectedFormat
      );

      customColumnFormatMap.set(column.name, columnFormattingRule);
    } else {
      customColumnFormatMap.delete(column.name);
    }

    this.updateFormatter({ customColumnFormatMap });
  }

  handleColumnAlignmentChange(
    modelIndex: ModelIndex,
    alignment: CanvasTextAlign | null
  ): void {
    const { model } = this.props;
    const column = model.columns[modelIndex];

    this.setState(({ columnAlignmentMap = EMPTY_MAP }) => {
      const newColumnAlignmentMap = new Map(columnAlignmentMap);
      if (alignment != null) {
        newColumnAlignmentMap.set(column.name, alignment);
      } else {
        newColumnAlignmentMap.delete(column.name);
      }
      return { columnAlignmentMap: newColumnAlignmentMap };
    });
  }

  handleMenu(e: React.MouseEvent<HTMLButtonElement>): void {
    e.stopPropagation();
    this.setState({ isMenuShown: true });
  }

  handleMenuClose(): void {
    this.setState({ isMenuShown: false, openOptions: [] });
  }

  handleMenuBack(): void {
    this.setState(({ openOptions }) => {
      const newOptions = [...openOptions];
      newOptions.pop();
      return { openOptions: newOptions };
    });
  }

  handleMenuSelect(option: OptionItem): void {
    this.setState(({ openOptions }) => ({
      openOptions: [...openOptions, option],
    }));
  }

  handleRequestFailed(event: EventT): void {
    const { detail: error } = event as CustomEvent;
    log.error('request failed:', error);
    this.stopLoading();
    const { partitionConfig, conditionalFormatEditIndex } = this.state;
    if (isMissingPartitionError(error) && partitionConfig != null) {
      // We'll try loading the initial partition again
      this.startLoading('Reloading partition...', { resetRanges: true });
      this.setState({ partitionConfig: undefined }, () => {
        this.initState();
      });
    } else if (conditionalFormatEditIndex !== null) {
      // Preview format failed — surface error in the editor instead of rolling back
      const errorMessage =
        (error as { errorMessage?: string })?.errorMessage ?? String(error);
      this.setState({
        conditionalFormatError: errorMessage,
        conditionalFormatPreview: undefined,
      });
    } else if (this.canRollback()) {
      this.startLoading('Rolling back changes...', { resetRanges: true });
      this.rollback();
    } else {
      log.error('Table failed and unable to rollback');
      const { onError } = this.props;
      onError(new Error(`Error displaying table: ${error}`));
    }
  }

  /**
   * Raise the loading scrim in response to a model-driven `PENDING` event. The
   * model is the start signal, mirroring how `UPDATED`/`COLUMNS_CHANGED` are
   * already the model-driven stop signal. Idempotent: the first message within
   * a commit wins (the `loadingScrimStartTime == null` guard collapses multiple
   * pending operations into a single scrim).
   */
  handlePending(event: EventT): void {
    const { detail } = event as CustomEvent<PendingOperationDetail | undefined>;
    const { text, options } = detail ?? {};
    if (this.loadingScrimStartTime == null) {
      this.startLoading(text ?? 'Loading...', {
        loadingCancelShown: false,
        ...options,
      });
    }
  }

  /**
   * Clear the loading scrim in response to a model-driven `PENDING_CLEARED`
   * event. Only needed for operations that do not naturally end in
   * `UPDATED`/`COLUMNS_CHANGED`/`REQUEST_FAILED`.
   *
   * The current contract assumes a single outstanding model-driven operation:
   * `handlePending` collapses concurrent `PENDING` events into one scrim, so
   * this clears unconditionally. That is consistent with the existing scrim,
   * which any model stop signal already clears regardless of what else is in
   * flight. Ref-counting overlapping operations is intentionally deferred to
   * the planned migration that routes the built-in `startLoading` calls
   * through `PENDING`/`PENDING_CLEARED`; only once every raise/clear goes
   * through this pair can a depth counter stay balanced (a counter added now
   * would desync against the direct `startLoading` callers).
   */
  handlePendingCleared(): void {
    this.stopLoading();
  }

  handleUpdate(): void {
    log.debug2('Received model update');

    const {
      advancedFilters,
      aggregationSettings,
      conditionalFormats,
      conditionalFormatEditIndex,
      conditionalFormatPreview,
      customColumns,
      quickFilters,
      reverse,
      rollupConfig,
      searchFilter,
      selectDistinctColumns,
      sorts,
    } = this.state;

    const config = {
      advancedFilters,
      aggregationSettings,
      conditionalFormats,
      conditionalFormatEditIndex,
      conditionalFormatPreview,
      customColumns,
      quickFilters,
      reverse,
      rollupConfig,
      searchFilter,
      selectDistinctColumns,
      sorts,
    };

    if (!IrisGridUtils.isEmptyConfig(config)) {
      this.lastLoadedConfig = config;
    } else {
      this.lastLoadedConfig = null;
    }

    this.grid?.forceUpdate();
    this.stopLoading();
  }

  handleTableChanged(): void {
    const { model } = this.props;
    // For partitioned tables, we want to rebuild filters on table change to ensure filters are applied to the new partition
    const { partitionConfig } = this.state;
    if (isPartitionedGridModel(model) && partitionConfig?.mode !== 'keys') {
      this.rebuildFilters();
    }
  }

  /**
   * Handle an inner-model swap on a proxy model (`SCHEMA_CHANGED`). The previous
   * model's `movedColumns` reference indices that may not exist in the new
   * model (e.g. a pivot exposes a different column set), so reset them to the
   * new model's initial order. The metric calculator is rebuilt separately when
   * the `getMetricCalculator` prop changes (see `componentDidUpdate`); a calc
   * whose seed `movedColumns` are now stale self-heals because `getMetrics`
   * reconciles against the grid's current `movedColumns` at draw time.
   */
  handleSchemaChanged(): void {
    const { model } = this.props;
    this.setState({ movedColumns: model.initialMovedColumns });

    // Clear the selection if the model type changed (keyed vs non-keyed)
    const currentSelection = this.grid?.state.selection;
    if (currentSelection == null) return;
    const modelIsKeyed = isKeyedGridModel(model);
    const selectionIsKeyed = currentSelection instanceof KeyedSelection;
    if (modelIsKeyed !== selectionIsKeyed) {
      this.grid?.clearSelectedRanges();
    }
  }

  handleViewChanged(metrics?: GridMetrics): void {
    const { model } = this.props;
    const selectionEndRow = this.grid?.state.selection.selectionEndRow ?? 0;
    let pendingRowCount = 0;
    if (isEditableGridModel(model) && model.isEditable) {
      assertNotNull(metrics);
      const { bottomViewport } = metrics;

      // We have an editable table that we can add new rows to
      // Display empty rows beneath the table rows that user can fill in
      const bottomNonFloating = model.rowCount - model.floatingBottomRowCount;
      if (selectionEndRow === bottomNonFloating - 1) {
        // Selection is in the last row, add another blank row
        pendingRowCount = model.pendingRowCount + 1;
      } else if (selectionEndRow === bottomNonFloating - 2) {
        // We may have just added a row based on selection moving, so just leave it as is
        pendingRowCount = model.pendingRowCount;
      } else {
        // Otherwise fill up the viewport with empty cells
        pendingRowCount = Math.max(
          0,
          bottomViewport -
            (model.rowCount - model.pendingRowCount) -
            model.floatingTopRowCount -
            model.floatingBottomRowCount -
            1
        );
      }
    }

    this.setState({ metrics, pendingRowCount });
  }

  /** @deprecated Use `handleGridSelectionChange` instead. */
  handleSelectionChanged(selectedRanges?: readonly GridRange[]): void {
    assertNotNull(selectedRanges);
    const { onSelectionChanged } = this.props;
    onSelectionChanged?.(selectedRanges);
  }

  handleGridSelectionChange(selection: Selection): void {
    const { onSelectionChange } = this.props;
    const { copyOperation } = this.state;
    this.setState({ gridSelection: selection });
    if (copyOperation != null) {
      this.setState({ copyOperation: null });
    }
    const { cursorRow } = selection;
    if (cursorRow != null) {
      this.setState({ gotoRow: `${cursorRow + 1}` });
    }
    onSelectionChange?.(selection);
    if (
      selection instanceof KeyedSelection &&
      selection.pendingRanges.length > 0
    ) {
      this.resolveKeyedSelection(selection);
    }
  }

  /**
   * Resolves a KeyedSelection with ranges outside the current viewport by
   * fetching the missing key values from the server. Triggered by
   * `Grid.setSelectedRanges` (plugin-driven programmatic selection) and by
   * shift+click/drag that spans a scrolled-away region.
   */
  async resolveKeyedSelection(pending: KeyedSelection): Promise<void> {
    const { model } = this.props;
    if (!isKeyedGridModel(model)) return;
    const { pendingRanges } = pending;
    if (pendingRanges.length === 0) return;

    try {
      const keyValues = await model.fetchKeyValuesForRowRanges(pendingRanges);
      // Bail if the user changed the selection while we were fetching.
      if (this.grid?.getSelection() !== pending) return;
      this.grid.setSelection(pending.resolve(keyValues));
    } catch (e) {
      log.error('resolveKeyedSelection failed', e);
      // Prevent the unusable pending selection from remaining installed indefinitely.
      if (this.grid?.getSelection() === pending) {
        this.grid.setSelection(pending.clear());
      }
    }
  }

  handleMovedColumnsChanged(
    movedColumns: readonly MoveOperation[],
    onChangeApplied?: () => void
  ): void {
    this.setState({ movedColumns }, onChangeApplied);
  }

  handleHeaderGroupsChanged(
    columnHeaderGroups: readonly (DhType.ColumnGroup | ColumnHeaderGroup)[]
  ): void {
    const { model } = this.props;
    const { columnHeaderGroups: prevColumnHeaderGroups } = this.state;
    if (prevColumnHeaderGroups === columnHeaderGroups) {
      return;
    }

    this.setState(
      {
        // undo/redo will pass already parsed groups
        // Parsing them again causes a loop with undo/redo that makes it unusable
        columnHeaderGroups: columnHeaderGroups.every(
          (group): group is ColumnHeaderGroup =>
            isColumnHeaderGroup(group) && group.isValid()
        )
          ? columnHeaderGroups
          : IrisGridUtils.parseColumnHeaderGroups(model, columnHeaderGroups)
              .groups,
      },
      () => this.grid?.forceUpdate()
    );
  }

  handleTooltipRef(tooltip: Tooltip): void {
    // Need to start the timer right away, since we're creating the tooltip when we want the timer to start
    if (tooltip != null) {
      tooltip.startTimer();
    }

    this.tooltip = tooltip;
  }

  handleConditionalFormatsChange(
    conditionalFormats: readonly SidebarFormattingRule[]
  ): void {
    log.debug('Updated conditional formats', conditionalFormats);
    this.setState({ conditionalFormats });
  }

  handleConditionalFormatCreate(): void {
    log.debug('Create new conditional format');
    const { openOptions, conditionalFormats } = this.state;
    this.setState({
      openOptions: [
        ...openOptions,
        {
          type: OptionType.CONDITIONAL_FORMATTING_EDIT,
          title: `Create Formatting Rule`,
        },
      ],
      conditionalFormatEditIndex: conditionalFormats.length,
      // Start with a blank rule
      conditionalFormatPreview: undefined,
    });
  }

  handleConditionalFormatEdit(index: number): void {
    log.debug('Edit conditional format', index);
    const { openOptions, conditionalFormats } = this.state;
    this.setState({
      openOptions: [
        ...openOptions,
        {
          type: OptionType.CONDITIONAL_FORMATTING_EDIT,
          title: `Edit Formatting Rule`,
        },
      ],
      conditionalFormatEditIndex: index,
      // Clone rule to preview temporary changes
      conditionalFormatPreview: { ...conditionalFormats[index] },
    });
  }

  // Apply live changes; clear any previous preview error on each new update
  handleConditionalFormatEditorUpdate = debounce(
    (conditionalFormatPreview?: SidebarFormattingRule): void => {
      this.setState({ conditionalFormatPreview, conditionalFormatError: null });
    },
    SET_CONDITIONAL_FORMAT_DEBOUNCE
  );

  handleConditionalFormatEditorSave(config: SidebarFormattingRule): void {
    log.debug('Save conditional format changes', config);
    this.setState(
      state => {
        if (state.conditionalFormatEditIndex === null) {
          log.debug('Invalid format index');
          return null;
        }
        const conditionalFormats = [...state.conditionalFormats];
        conditionalFormats[state.conditionalFormatEditIndex] = config;
        return { conditionalFormats };
      },
      () => {
        this.handleMenuBack();
      }
    );
  }

  handleConditionalFormatEditorCancel(): void {
    this.handleMenuBack();
    // Not resetting conditionalFormatPreview here
    // to prevent editor fields change during the menu transition
    this.setState({
      conditionalFormatEditIndex: null,
      conditionalFormatError: null,
    });
  }

  handleUpdateCustomColumns(customColumns: readonly string[]): void {
    log.info(`handleUpdateCustomColumns:`, customColumns);

    const { model } = this.props;
    const {
      movedColumns,
      sorts,
      quickFilters,
      advancedFilters,
      selectDistinctColumns,
      columnHeaderGroups,
    } = this.state;

    const { columns } = model;
    const oldCustomColumns = model.customColumns.map(
      customColumn => `${customColumn}`
    );

    const removedColumnNames = IrisGridUtils.getRemovedCustomColumnNames(
      oldCustomColumns,
      customColumns
    );
    if (removedColumnNames.length > 0) {
      const newSorts = IrisGridUtils.removeSortsInColumns(
        sorts,
        removedColumnNames
      );
      const newQuickFilters = IrisGridUtils.removeFiltersInColumns(
        columns,
        quickFilters,
        removedColumnNames
      );
      const newAdvancedFilters = IrisGridUtils.removeFiltersInColumns(
        columns,
        advancedFilters,
        removedColumnNames
      );
      const newMovedColumns = IrisGridUtils.removeColumnFromMovedColumns(
        columns,
        movedColumns,
        removedColumnNames
      );
      const newSelectDistinctColumns =
        IrisGridUtils.removeColumnsFromSelectDistinctColumns(
          selectDistinctColumns,
          removedColumnNames
        );
      if (newSorts.length !== sorts.length) {
        log.debug('removing sorts from removed custom columns...');
        this.requestSortsChange(newSorts);
      }
      if (
        newQuickFilters.size !== quickFilters.size ||
        newAdvancedFilters.size !== advancedFilters.size
      ) {
        log.debug(`removing filters from removed custom columns...`);
        if (newQuickFilters.size !== quickFilters.size) {
          this.requestQuickFiltersChange(newQuickFilters);
        }
        if (newAdvancedFilters.size !== advancedFilters.size) {
          this.setState({ advancedFilters: newAdvancedFilters });
        }
      }
      const newColumnHeaderGroups =
        IrisGridUtils.removeMissingColumnsFromColumnHeaderGroups(
          columnHeaderGroups,
          name =>
            !removedColumnNames.includes(name) &&
            model.getColumnIndexByName(name) != null
        );
      if (
        newColumnHeaderGroups.length !== columnHeaderGroups.length ||
        newColumnHeaderGroups.some(
          (group, i) => group !== columnHeaderGroups[i]
        )
      ) {
        log.debug(`removing removed custom columns from header groups...`);
        this.setState({
          columnHeaderGroups: IrisGridUtils.parseColumnHeaderGroups(
            model,
            newColumnHeaderGroups
          ).groups,
        });
      }
      if (!deepEqual(movedColumns, newMovedColumns)) {
        log.debug(
          `change moved columns for removed custom columns`,
          newMovedColumns
        );
        this.setState({ movedColumns: newMovedColumns });
      }
      if (!deepEqual(selectDistinctColumns, newSelectDistinctColumns)) {
        log.debug(
          `change selectDistinct columns for removed custom columns`,
          newMovedColumns
        );
        this.setState({ selectDistinctColumns: newSelectDistinctColumns });
      }
    }

    if (!deepEqual(oldCustomColumns, customColumns)) {
      // Keep the columns the filters are keyed by until the model has the new
      // columns. Keep the earliest, if the model hasn't changed them yet.
      this.modelColumns ??= columns;
    }

    this.setState({ customColumns });
    if (customColumns.length > 0) {
      // If there are no custom columns, the change handler never fires
      // This causes the loader to stay until canceled by the user
      this.startLoading('Applying custom columns...');
    }
  }

  handleCustomColumnsChanged(): void {
    log.debug('Model columns changed');
    const { isReady } = this.state;
    if (isReady) {
      this.remapFiltersToModelColumns();
      this.syncColumnHeaderGroupsFromModel();
      this.updateMetrics();

      // Make sure stopLoading() is called after the updateMetrics call,
      // otherwise IrisGridModelUpdater queues an extra setViewport based on old metrics.
      this.stopLoading();
    } else {
      this.loadTableState();
    }
  }

  /**
   * Re-keys the filters to the model's columns after custom columns changed
   * them. Columns can move, e.g. removing an added custom column moves the
   * columns after it, while removing one that replaced a column moves none.
   */
  private remapFiltersToModelColumns(): void {
    const oldColumns = this.modelColumns;
    const { model } = this.props;
    // Applying custom columns gives the model a new columns array. Changes
    // that keep the array, e.g. freezing a column, don't complete the change.
    if (oldColumns == null || oldColumns === model.columns) {
      return;
    }
    this.modelColumns = undefined;
    const { quickFilters, advancedFilters } = this.state;
    const newQuickFilters = IrisGridUtils.remapFiltersToColumns(
      quickFilters,
      oldColumns,
      model.columns
    );
    const newAdvancedFilters = IrisGridUtils.remapFiltersToColumns(
      advancedFilters,
      oldColumns,
      model.columns
    );
    if (!deepEqual([...newQuickFilters.keys()], [...quickFilters.keys()])) {
      log.debug('re-keying quick filters to the new columns');
      this.requestQuickFiltersChange(newQuickFilters);
    }
    if (
      !deepEqual([...newAdvancedFilters.keys()], [...advancedFilters.keys()])
    ) {
      log.debug('re-keying advanced filters to the new columns');
      this.setState({ advancedFilters: newAdvancedFilters });
    }
  }

  /**
   * Adopts the model's column header groups when they're the same groups as
   * this grid's, so the grid has the child column indexes the model re-parsed
   * them with after its columns changed (e.g. a custom column was removed).
   * Groups that differ, e.g. those of a rollup that replaced the model, are
   * left alone so this grid's groups come back when it's removed.
   */
  private syncColumnHeaderGroupsFromModel(): void {
    const { model } = this.props;
    const { columnHeaderGroups } = this.state;
    const modelGroups = model.columnHeaderGroups;
    if (modelGroups === columnHeaderGroups) {
      return;
    }
    const toConfig = (groups: readonly ColumnHeaderGroup[]) =>
      groups.map(({ name, children }) => ({ name, children }));
    if (deepEqual(toConfig(modelGroups), toConfig(columnHeaderGroups))) {
      this.setState({ columnHeaderGroups: modelGroups });
    }
  }

  /**
   * Rebuild the metric calculator when the `getMetricCalculator` prop swaps for
   * a different factory (e.g. entering or leaving a pivot, where the
   * pivot-builder middleware flips the prop). The renderer and mouse handlers
   * are recomputed via their memoized getters on the next render and do not
   * need explicit handling here.
   *
   * User column-widths / row-heights from the previous calculator are not
   * carried over: a factory swap means the column set has effectively changed,
   * so the stored sizes wouldn't map to anything meaningful.
   *
   * Moved columns are NOT reset here — that is owned by `handleSchemaChanged`
   * (the `SCHEMA_CHANGED` event) so that a plain prop swap against the same
   * model preserves the user's layout. The new calculator is seeded with the
   * current moved columns; `getMetrics` reconciles against the grid's live
   * `movedColumns` at draw time, so a later reset stays consistent.
   */
  maybeRebuildMetricCalculator(): void {
    const { getMetricCalculator } = this.props;
    if (getMetricCalculator === this.lastMetricCalculatorFactory) return;

    const { model } = this.props;
    const { movedColumns } = this.state;
    const next = getMetricCalculator({
      userColumnWidths: new Map(),
      userRowHeights: new Map(),
      movedColumns,
      initialColumnWidths: new Map(
        model?.layoutHints?.hiddenColumns?.map(name => [
          model.getColumnIndexByName(name),
          0,
        ])
      ),
    });
    this.lastMetricCalculatorFactory = getMetricCalculator;
    log.debug('Swapping metric calculator', next);
    // Also push the new calculator onto the Grid synchronously so any
    // immediately-following read of `Grid.metricCalculator` (before React has
    // committed the setState below) uses the new instance against the new
    // model rather than invoking the old calculator and potentially throwing.
    if (this.grid != null) {
      this.grid.metricCalculator = next;
    }
    this.setState({ metricCalculator: next });
  }

  handlePendingCommitClicked(): Promise<void> {
    return this.commitPending();
  }

  handlePendingDiscardClicked(): Promise<void> {
    return this.discardPending();
  }

  handlePendingDataUpdated(): void {
    log.debug('pending data updated');
    const { model } = this.props;
    const { pendingDataMap, pendingDataErrors } = model;
    this.setState({
      pendingDataMap,
      pendingDataErrors,
      pendingSaveError: null,
    });
    this.grid?.forceUpdate();
  }

  handleResizeColumn(modelIndex: number): void {
    const { metrics, metricCalculator } = this.state;
    if (!metrics) throw new Error('Metrics not set');

    const contentWidth = getOrThrow(metrics.contentColumnWidths, modelIndex);

    const userWidths = metricCalculator.getUserColumnWidths();
    if (userWidths.has(modelIndex)) {
      metricCalculator.resetColumnWidth(modelIndex);
      metricCalculator.setCalculatedColumnWidth(modelIndex, contentWidth);
    } else {
      metricCalculator.setColumnWidth(modelIndex, contentWidth);
    }

    this.grid?.forceUpdate();
  }

  handleResizeAllColumns(): void {
    const { metrics, metricCalculator } = this.state;
    if (!metrics) throw new Error('Metrics not set');

    const allColumns = [...metrics.allColumnWidths.entries()];
    const visibleColumns = allColumns
      .filter(([_, width]) => width !== 0)
      .map(([modelIndex]) => modelIndex);

    const contentWidths = metrics.contentColumnWidths;
    const userWidths = metricCalculator.getUserColumnWidths();

    const manualColumns = visibleColumns.filter(modelIndex =>
      userWidths.has(modelIndex)
    );

    if (visibleColumns.length === manualColumns.length) {
      // All columns are manually sized, flip all to auto resize
      for (let i = 0; i < visibleColumns.length; i += 1) {
        const modelIndex = visibleColumns[i];
        const contentWidth = getOrThrow(contentWidths, modelIndex);
        metricCalculator.resetColumnWidth(modelIndex);
        metricCalculator.setCalculatedColumnWidth(modelIndex, contentWidth);
      }
    } else {
      // Flip all to manual sized
      for (let i = 0; i < visibleColumns.length; i += 1) {
        const modelIndex = visibleColumns[i];
        const contentWidth = getOrThrow(contentWidths, modelIndex);
        metricCalculator.setColumnWidth(modelIndex, contentWidth);
      }
    }

    this.grid?.forceUpdate();
  }

  /**
   * User added, removed, or changed the order of aggregations, or position
   * @param aggregationSettings The new aggregation settings
   * @param added The aggregations that were added
   * @param removed The aggregations that were removed
   */
  handleAggregationsChange(
    aggregationSettings: AggregationSettings,
    added: AggregationOperation[] = [],
    removed: AggregationOperation[] = []
  ): void {
    log.debug('handleAggregationsChange', aggregationSettings, added, removed);
    const { rollupConfig } = this.state;
    const isRollup = (rollupConfig?.columns?.length ?? 0) > 0;
    // Do not start loading if this is rollup and added / removed aggregations are prohibited for rollups
    const changes = [...added, ...removed];
    const shouldStartLoading = !(
      isRollup &&
      changes.length > 0 &&
      changes.every(op => AggregationUtils.isRollupProhibited(op))
    );

    if (shouldStartLoading) {
      this.startLoading(
        `Aggregating ${aggregationSettings.aggregations
          .map(a => a.operation)
          .join(', ')}...`
      );
    }
    this.setState({ aggregationSettings });
  }

  /**
   * A specific aggregation has been modified
   * @param aggregation The new aggregation
   */
  handleAggregationChange(aggregation: Aggregation): void {
    log.debug('handleAggregationChange', aggregation);
    const { rollupConfig } = this.state;
    const isRollup = (rollupConfig?.columns?.length ?? 0) > 0;
    // Do not start loading if this is rollup and the aggregation is prohibited for rollups
    const shouldStartLoading = !(
      isRollup && AggregationUtils.isRollupProhibited(aggregation.operation)
    );

    if (shouldStartLoading) {
      this.startLoading(`Aggregating ${aggregation.operation}...`);
    }

    this.setState(({ aggregationSettings }) => ({
      selectedAggregation: aggregation,
      aggregationSettings: {
        ...aggregationSettings,
        aggregations: aggregationSettings.aggregations.map(a =>
          a.operation === aggregation.operation ? aggregation : a
        ),
      },
    }));
  }

  /**
   * An aggregations has been selected for editing
   * @param aggregation The aggregation to edit
   */
  handleAggregationEdit(aggregation: Aggregation): void {
    log.debug('handleAggregationEdit', aggregation);

    const { openOptions } = this.state;

    this.setState({
      openOptions: [
        ...openOptions,
        {
          type: OptionType.AGGREGATION_EDIT,
          title: `Edit Columns to ${aggregation.operation}`,
        },
      ],
      selectedAggregation: aggregation,
    });
  }

  handleRollupChange(rollupConfig: UIRollupConfig): void {
    log.info('Rollup change', rollupConfig);

    // Un-hide hidden group-by columns.
    if (rollupConfig?.columns != null && rollupConfig.columns.length > 0) {
      const { metricCalculator } = this.state;
      const userColumnWidthsByName =
        metricCalculator.getUserColumnWidthsByName();
      rollupConfig.columns.forEach(name => {
        if (userColumnWidthsByName.get(name) === 0) {
          metricCalculator.resetColumnWidthByName(name);
        }
      });
    }

    this.resetGridViewState();
    this.clearAllFilters(true);

    this.startLoading(
      `Grouping by columns ${rollupConfig?.columns?.join(', ') ?? ''}...`
    );

    this.requestSortsChange(EMPTY_ARRAY);

    // Have to clear select distinct since rollup uses the original columns, not the current ones.
    // IrisGridProxyModel has a check to prevent model update
    // when selectDistinctModel is cleared and the rollupConfig is set on the model.
    this.setState({
      rollupConfig,
      movedColumns: EMPTY_ARRAY,
      frozenColumns: EMPTY_ARRAY,
      reverse: false,
      selectDistinctColumns: EMPTY_ARRAY,
    });
  }

  handleSelectDistinctChanged(columnNames: readonly ColumnName[]): void {
    log.debug('SelectDistinct change', columnNames);

    this.resetGridViewState();

    this.showAllColumns();
    this.clearAllFilters(true);
    this.clearAllAggregations();

    this.startLoading(
      `Selecting distinct values in ${
        columnNames.length > 0 ? columnNames.join(', ') : ''
      }...`
    );

    this.requestSortsChange(EMPTY_ARRAY);

    this.setState({
      selectDistinctColumns: columnNames,
      movedColumns: [],
      reverse: false,
    });
  }

  handleDownloadTableStart(): void {
    const { canDownloadCsv } = this.props;
    if (canDownloadCsv) {
      this.setState({
        isTableDownloading: true,
        tableDownloadProgress: 0,
        tableDownloadEstimatedTime: null,
        tableDownloadStatus: TableCsvExporter.DOWNLOAD_STATUS.INITIATING,
      });
    } else {
      log.error(
        'Attempted to handleDownloadTableStart for user without download CSV permission.'
      );
    }
  }

  handleDownloadTable(
    fileName: string,
    frozenTable: DhType.Table,
    tableSubscription: DhType.TableViewportSubscription,
    snapshotRanges: readonly GridRange[],
    modelRanges: readonly GridRange[],
    includeColumnHeaders: boolean,
    useUnformattedValues: boolean
  ): void {
    const { canDownloadCsv } = this.props;
    if (canDownloadCsv) {
      log.info(
        'start table downloading',
        fileName,
        frozenTable,
        tableSubscription,
        snapshotRanges,
        modelRanges,
        includeColumnHeaders,
        useUnformattedValues
      );
      this.setState(() => {
        if (this.tableSaver) {
          this.tableSaver.startDownload(
            fileName,
            frozenTable,
            tableSubscription,
            snapshotRanges,
            modelRanges,
            includeColumnHeaders,
            useUnformattedValues
          );
        }
        return {
          tableDownloadStatus: TableCsvExporter.DOWNLOAD_STATUS.DOWNLOADING,
        };
      });
    } else {
      log.error(
        'Attempted to handleDownloadTable for user without download CSV permission.'
      );
    }
  }

  /**
   * Aggregation editing has completed. Need to filter out any aggregations that have no columns selected
   */
  removeEmptyAggregations(): void {
    log.debug('removeEmptyAggregations');

    this.setState(({ aggregationSettings }) => {
      const { aggregations } = aggregationSettings;
      const newAggregations = aggregations.filter(
        a => a.selected.length > 0 || a.invert
      );
      if (newAggregations.length !== aggregations.length) {
        return {
          selectedAggregation: null,
          aggregationSettings: {
            ...aggregationSettings,
            aggregations: newAggregations,
          },
        };
      }
      return { selectedAggregation: null, aggregationSettings };
    });
  }

  async seekRow(inputString: string, isBackwards = false): Promise<void> {
    const {
      gotoValueSelectedColumnName: selectedColumnName,
      gotoValueSelectedFilter,
    } = this.state;
    const { model } = this.props;
    const { dh } = model;
    if (!model.isSeekRowAvailable) {
      return;
    }

    if (inputString === '') {
      return;
    }
    const selectedColumn = IrisGridUtils.getColumnByName(
      model.columns,
      selectedColumnName
    );

    if (selectedColumn === undefined) {
      return;
    }

    let searchFromRow = this.grid?.state.selection.cursorRow;

    if (searchFromRow == null) {
      searchFromRow = 0;
    }

    const isContains =
      gotoValueSelectedFilter === FilterType.contains ||
      gotoValueSelectedFilter === FilterType.containsIgnoreCase;
    const isIgnoreCase =
      gotoValueSelectedFilter === FilterType.eqIgnoreCase ||
      gotoValueSelectedFilter === FilterType.containsIgnoreCase;

    try {
      const { formatter } = model;
      const columnDataType = TableUtils.getNormalizedType(selectedColumn.type);

      let rowIndex;

      switch (columnDataType) {
        case TableUtils.dataType.CHAR:
        case TableUtils.dataType.STRING: {
          rowIndex = await model.seekRow(
            searchFromRow,
            selectedColumn,
            dh.ValueType.STRING,
            inputString,
            isIgnoreCase,
            isContains,
            isBackwards ?? false
          );
          break;
        }
        case TableUtils.dataType.DATETIME: {
          const [startDate] = DateUtils.parseDateRange(
            dh,
            inputString,
            formatter.timeZone
          );
          rowIndex = await model.seekRow(
            searchFromRow,
            selectedColumn,
            dh.ValueType.DATETIME,
            startDate,
            undefined,
            undefined,
            isBackwards ?? false
          );
          break;
        }
        case TableUtils.dataType.DECIMAL:
        case TableUtils.dataType.INT: {
          if (
            !TableUtils.isBigDecimalType(selectedColumn.type) &&
            !TableUtils.isBigIntegerType(selectedColumn.type)
          ) {
            let inputValue = parseInt(inputString, 10);
            if (inputString === '-Infinity') {
              inputValue = Number.NEGATIVE_INFINITY;
            } else if (inputString === 'Infinity') {
              inputValue = Number.POSITIVE_INFINITY;
            }

            rowIndex = await model.seekRow(
              searchFromRow,
              selectedColumn,
              dh.ValueType.NUMBER,
              inputValue,
              undefined,
              undefined,
              isBackwards ?? false
            );
          } else {
            rowIndex = await model.seekRow(
              searchFromRow,
              selectedColumn,
              dh.ValueType.STRING,
              inputString,
              undefined,
              undefined,
              isBackwards ?? false
            );
          }
          break;
        }
        default: {
          rowIndex = await model.seekRow(
            searchFromRow,
            selectedColumn,
            dh.ValueType.STRING,
            this.tableUtils.makeValue(
              selectedColumn.type,
              inputString,
              formatter.timeZone
            ),
            undefined,
            undefined,
            isBackwards ?? false
          );
        }
      }

      this.grid?.setFocusRow(rowIndex);
      this.setState({ gotoValueError: '' });
    } catch (e: unknown) {
      this.setState({ gotoValueError: 'invalid input' });
    }
  }

  handleCancelDownloadTable(): void {
    this.tableSaver?.cancelDownload();
    this.setState({ isTableDownloading: false });
  }

  handleDownloadProgressUpdate = throttle(
    (
      tableDownloadProgress: number,
      tableDownloadEstimatedTime: number | null
    ) => {
      const { tableDownloadStatus } = this.state;
      if (
        tableDownloadStatus === TableCsvExporter.DOWNLOAD_STATUS.DOWNLOADING
      ) {
        this.setState({
          tableDownloadProgress,
          tableDownloadEstimatedTime,
        });
      }
    },
    UPDATE_DOWNLOAD_THROTTLE
  );

  handleDownloadCompleted(): void {
    this.setState({
      isTableDownloading: false,
      tableDownloadProgress: 100,
      tableDownloadStatus: TableCsvExporter.DOWNLOAD_STATUS.FINISHED,
    });
  }

  handleDownloadCanceled(): void {
    this.setState({
      isTableDownloading: false,
      tableDownloadProgress: 0,
      tableDownloadStatus: TableCsvExporter.DOWNLOAD_STATUS.CANCELED,
    });
  }

  /**
   * Delete the specified ranges from the table.
   * @param ranges The ranges to delete
   */
  deleteRanges(ranges: readonly GridRange[]): void {
    const { model } = this.props;
    if (!isDeletableGridModel(model) || !model.isDeletable) {
      throw new Error('Model does not support deleting ranges');
    }

    this.pending.add(model.delete(ranges)).catch(e => {
      if (!PromiseUtils.isCanceled(e)) {
        log.error('Unable to delete ranges', ranges, e);
      }
    });
  }

  resetColumnSelection(): void {
    if (this.grid == null) {
      return;
    }
    const { isSelectingColumn } = this.props;
    if (isSelectingColumn) {
      const { columnAllowedCursor } = this.props;
      this.grid.setState({ cursor: columnAllowedCursor });
    } else {
      this.grid.setState({ cursor: null });
      this.setState({ hoverSelectColumn: null });
    }
  }

  resetGridViewState(forceUpdate = true): void {
    if (!this.grid) {
      return;
    }

    this.grid.clearSelectedRanges();
    this.grid.setViewState(
      { left: 0, top: 0, topOffset: 0, leftOffset: 0 },
      forceUpdate
    );
  }

  sendStateChange(): void {
    if (!this.grid) {
      return;
    }
    const { state: irisGridState } = this;
    const { state: gridState } = this.grid;
    const { onStateChange } = this.props;

    onStateChange(irisGridState, gridState);
  }

  handleOverflowClose(): void {
    this.setState({
      showOverflowModal: false,
    });
    this.grid?.focus(); // Focus on the grid after closing the overflow modal
  }

  handleOpenNoPastePermissionModal(errorMessage: string): void {
    this.setState({
      showNoPastePermissionModal: true,
      noPastePermissionError: errorMessage,
    });
  }

  handleCloseNoPastePermissionModal(): void {
    this.setState({
      showNoPastePermissionModal: false,
    });
  }

  getColumnBoundingRect(): DOMRect {
    const { metrics, shownColumnTooltip } = this.state;
    assertNotNull(metrics);
    assertNotNull(shownColumnTooltip);
    const gridRect = this.gridWrapper?.getBoundingClientRect();
    const popperMargin = 20;
    assertNotNull(gridRect);
    const {
      columnHeaderHeight,
      allColumnXs,
      allColumnWidths,
      width,
      columnHeaderMaxDepth,
      scaleX,
      scaleY,
    } = metrics;
    const columnX = allColumnXs.get(shownColumnTooltip);
    const columnWidth = allColumnWidths.get(shownColumnTooltip);

    assertNotNull(columnX);
    assertNotNull(columnWidth);

    const left =
      gridRect.left +
      clamp(
        (columnX + columnWidth / 2) * scaleX,
        popperMargin,
        width * scaleX - popperMargin
      );

    return {
      top:
        gridRect.top + (columnHeaderMaxDepth - 1) * columnHeaderHeight * scaleY,
      left,
      bottom: gridRect.top + columnHeaderMaxDepth * columnHeaderHeight * scaleY,
      right: left + 1,
      width: 1,
      height: columnHeaderHeight * scaleY,
      x: left,
      y: gridRect.top,
      toJSON: () => {
        throw new Error('not implemented');
      },
    };
  }

  getOverflowButtonTooltip = memoize(
    (overflowButtonTooltipProps: CSSProperties): ReactNode => {
      if (overflowButtonTooltipProps == null) {
        return null;
      }

      const wrapperStyle: CSSProperties = {
        position: 'absolute',
        ...overflowButtonTooltipProps,
        pointerEvents: 'none',
      };

      const popperOptions: PopperOptions = {
        placement: 'left',
        modifiers: {
          flip: {
            behavior: ['left', 'right'],
          },
        },
      };

      return (
        <div style={wrapperStyle}>
          <Tooltip
            key={Date.now()}
            options={popperOptions}
            ref={this.handleTooltipRef}
          >
            View full contents
          </Tooltip>
        </div>
      );
    },
    { max: 1 }
  );

  getExpandCellTooltip = memoize(
    (expandCellTooltipProps: CSSProperties): ReactNode => {
      if (expandCellTooltipProps == null) {
        return null;
      }

      const { expandTooltipDisplayValue } = this.state;
      const { model } = this.props;
      const isExpandAllAvailable =
        isExpandableGridModel(model) && model.isExpandAllAvailable;

      const wrapperStyle: CSSProperties = {
        position: 'absolute',
        ...expandCellTooltipProps,
        pointerEvents: 'none',
      };

      const popperOptions: PopperOptions = {
        placement: 'bottom-start',
      };

      return (
        <div style={wrapperStyle}>
          <Tooltip
            key={Date.now()}
            options={popperOptions}
            ref={this.handleTooltipRef}
          >
            <div style={{ textAlign: 'left' }}>
              Click to {expandTooltipDisplayValue} row
              {isExpandAllAvailable && (
                <>
                  <br />
                  {ContextActionUtils.isMacPlatform() ? '⌘' : 'Ctrl+'}Click to
                  expand row and all children
                </>
              )}
            </div>
          </Tooltip>
        </div>
      );
    },
    { max: 1 }
  );

  getHoverTooltip = memoize(
    (hoverTooltipProps: CSSProperties): ReactNode => {
      if (hoverTooltipProps == null) {
        return null;
      }

      const { hoverDisplayValue } = this.state;

      const wrapperStyle: CSSProperties = {
        position: 'absolute',
        ...hoverTooltipProps,
        pointerEvents: 'none',
      };

      const popperOptions: PopperOptions = {
        placement: 'bottom',
      };

      return (
        <div style={wrapperStyle}>
          <Tooltip options={popperOptions} ref={this.handleTooltipRef}>
            <div className="link-hover-tooltip">{hoverDisplayValue}</div>
          </Tooltip>
        </div>
      );
    },
    { max: 1 }
  );

  handleGotoRowSelectedRowNumberSubmit(): void {
    const { gotoRow: rowNumber } = this.state;
    this.focusRowInGrid(rowNumber);
  }

  focusRowInGrid(rowNumber: string): void {
    const { model } = this.props;
    const { rowCount } = model;
    this.setState({ gotoRow: rowNumber });
    if (rowNumber === '') {
      this.setState({ gotoRowError: '', gotoValueError: '' });
      return;
    }
    const rowInt = parseInt(rowNumber, 10);
    if (rowInt > rowCount || rowInt < -rowCount) {
      this.setState({ gotoRowError: 'Invalid row index' });
    } else if (rowInt === 0) {
      this.setState({ gotoRowError: '', gotoValueError: '' });
      this.grid?.setFocusRow(0);
    } else if (rowInt < 0) {
      this.setState({ gotoRowError: '', gotoValueError: '' });
      this.grid?.setFocusRow(rowInt + rowCount);
    } else {
      this.grid?.setFocusRow(rowInt - 1);
      this.setState({ gotoRowError: '', gotoValueError: '' });
    }
  }

  handleGotoRowSelectedRowNumberChanged(
    event: ChangeEvent<HTMLInputElement>
  ): void {
    const rowNumber = event.target.value;
    this.focusRowInGrid(rowNumber);
  }

  getColumnTooltip(
    visibleIndex: VisibleIndex,
    metrics: GridMetrics,
    model: IrisGridModel
  ): ReactNode {
    const {
      columnHeaderHeight,
      columnHeaderMaxDepth,
      allColumnXs,
      allColumnWidths,
      width,
    } = metrics;
    const columnX = allColumnXs.get(visibleIndex);
    const columnWidth = allColumnWidths.get(visibleIndex);

    if (columnX == null || columnWidth == null) {
      return null;
    }

    /**
     * Create a wrapper dom element, the size of the column header.
     * The wrapper acts as tooltip parent, the  tooltip component
     * will trigger hide on mouseleave of wrapper or tooltip.
     * The wrapper should be bound to within the grid dimensions,
     * so popper only remains triggered while mouse is inside the panel.
     */
    const boundedLeft = Math.max(0, columnX);
    let boundedWidth = columnWidth;
    if (columnX + columnWidth > width) {
      // column is extending past right edge
      boundedWidth = width - columnX;
    } else if (columnX < 0) {
      // column is extending past left edge
      boundedWidth = columnWidth - Math.abs(columnX);
    }

    const wrapperStyle: CSSProperties = {
      position: 'absolute',
      top: (columnHeaderMaxDepth - 1) * columnHeaderHeight,
      left: boundedLeft,
      width: boundedWidth,
      height: columnHeaderHeight,
      pointerEvents: 'none',
    };

    /**
     * Because the popper parent wrapper center is no longer the same as
     * the column label center, we create a popper virtual ref, to handle
     * positioning and keep the popper centered on the label. Creates a
     * 1px x headerHeight virtual object, placed centered on the column
     * label, clamped to 0 + margin to width - margin. We add a margin,
     * otherwise the arrow wants to escape the boundary.
     */
    const virtualReference: ReferenceObject = {
      clientWidth: 1,
      clientHeight: columnHeaderHeight,
      getBoundingClientRect: this.getColumnBoundingRect,
    };

    const popperOptions: PopperOptions = {
      placement: 'bottom',
      modifiers: {
        flip: {
          behavior: ['bottom', 'top'],
        },
      },
    };

    const modelColumn = this.getModelColumn(visibleIndex);
    if (modelColumn == null) return null;

    const column = model.columns[modelColumn];
    if (column == null) return null;

    return (
      <div style={wrapperStyle}>
        <Tooltip
          key={column.name}
          timeout={400}
          interactive
          options={popperOptions}
          ref={this.handleTooltipRef}
          referenceObject={virtualReference}
          onExited={() => {
            this.setState({ shownColumnTooltip: null });
          }}
        >
          <ColumnStatistics
            model={model}
            column={column}
            onStatistics={() => {
              this.tooltip?.update();
            }}
          />
        </Tooltip>
      </div>
    );
  }

  handleGotoValueSelectedColumnNameChanged(columnName: ColumnName): void {
    const { model } = this.props;
    const cursorRow = this.grid?.state.selection.cursorRow;
    const {
      gotoValueSelectedColumnName: prevColumnName,
      gotoValueManuallyChanged,
    } = this.state;

    if (cursorRow != null) {
      const index = model.getColumnIndexByName(columnName);
      const column = IrisGridUtils.getColumnByName(model.columns, columnName);
      const prevColumn = IrisGridUtils.getColumnByName(
        model.columns,
        prevColumnName
      );
      if (index == null || column == null) {
        return;
      }
      const value = model.valueForCell(index, cursorRow);
      const text = IrisGridUtils.convertValueToText(value, column.type);

      // do NOT update value if user manually changed value AND column type remains the same
      if (gotoValueManuallyChanged && column.type === prevColumn?.type) {
        this.setState({
          gotoValueSelectedColumnName: columnName,
          gotoValueError: '',
        });
      } else {
        // do update, and set goToValueManuallyChanged to false because value was automatically changed
        this.setState({
          gotoValueSelectedColumnName: columnName,
          gotoValue: text,
          gotoValueError: '',
          gotoValueManuallyChanged: false,
        });
      }
    }
    this.setState({
      gotoValueSelectedColumnName: columnName,
      gotoValueError: '',
    });
  }

  handleGotoValueSelectedFilterChanged(value: FilterTypeValue): void {
    this.setState({ gotoValueSelectedFilter: value, gotoValueError: '' });
  }

  handleGotoValueChanged = (input: string): void => {
    this.setState({ gotoValue: input, gotoValueManuallyChanged: true });
    this.debouncedSeekRow(input);
  };

  debouncedSeekRow = debounce((input: string): void => {
    this.seekRow(input);
  }, SEEK_ROW_DEBOUNCE);

  handleGotoValueSubmitted(isBackwards?: boolean): void {
    const { gotoValue } = this.state;
    this.seekRow(gotoValue, isBackwards);
  }

  /**
   * Render the input field for the focused filter
   * @param metrics Grid metrics
   * @param metricCalculator Metric calculator
   * @param focusedFilterBarColumn Column index for the focused filter
   * @param quickFilters Quick filters map
   * @param advancedFilters Advanced filters map
   * @returns The filter input field element or null if not applicable
   */
  getFilterBarInput(
    metrics: GridMetrics | undefined,
    metricCalculator: IrisGridMetricCalculator,
    focusedFilterBarColumn: VisibleIndex | null,
    quickFilters: ReadonlyQuickFilterMap,
    advancedFilters: ReadonlyAdvancedFilterMap
  ): ReactElement | null {
    if (metrics == null || focusedFilterBarColumn == null) {
      return null;
    }

    const metricState = this.getMetricState();
    if (metricState == null) {
      return null;
    }

    const filterBoxCoordinates = metricCalculator.getFilterInputCoordinates(
      focusedFilterBarColumn,
      metricState,
      metrics
    );
    if (filterBoxCoordinates == null) {
      return null;
    }

    const debounceMs = Math.min(
      Math.max(IrisGrid.minDebounce, Math.round(metrics.rowCount / 200)),
      IrisGrid.maxDebounce
    );
    const {
      x,
      y,
      width: fieldWidth,
      height: fieldHeight,
    } = filterBoxCoordinates;
    const { width } = metrics;
    const style = {
      top: y,
      left: x,
      minWidth: Math.min(fieldWidth, width - x), // Don't cause overflow
      height: fieldHeight,
    };
    let value = '';
    let isValid = true;
    const modelColumn = this.getModelColumn(focusedFilterBarColumn);
    assertNotNull(modelColumn);
    const quickFilter = quickFilters.get(modelColumn);
    const advancedFilter = advancedFilters.get(modelColumn);
    if (quickFilter != null) {
      value = quickFilter.text;
      isValid = quickFilter.filter != null;
    }
    const isBarFiltered = quickFilters.size !== 0 || advancedFilters.size !== 0;
    const showAdvancedFilterButton =
      metricCalculator.getAdvancedFilterButtonCoordinates(
        focusedFilterBarColumn,
        metricState,
        metrics
      ) != null;
    return (
      <FilterInputField
        ref={this.filterInputRef}
        style={style}
        className={classNames({
          error: !isValid,
          active: value !== '' || advancedFilter != null,
          'iris-grid-has-filter': isBarFiltered,
        })}
        showAdvancedFilterButton={showAdvancedFilterButton}
        isAdvancedFilterSet={advancedFilter != null}
        onAdvancedFiltersTriggered={() => {
          this.setState({ shownAdvancedFilter: focusedFilterBarColumn });
        }}
        key={focusedFilterBarColumn}
        onChange={this.handleFilterBarChange}
        onDone={this.handleFilterBarDone}
        onTab={this.handleFilterBarTab}
        onContextMenu={this.grid?.handleContextMenu}
        debounceMs={debounceMs}
        value={value}
      />
    );
  }

  render(): ReactElement | null {
    const {
      children,
      customFilters,
      getDownloadWorker,
      isQuickFiltersReadOnly,
      isSelectingColumn,
      isSortsReadOnly,
      isStuckToBottom,
      isStuckToRight,
      model,
      name,
      onlyFetchVisibleColumns,
      alwaysFetchColumns,
      advancedSettings,
      onAdvancedSettingsChange,
      canDownloadCsv,
      onCreateChart,
      transformTableOptions,
    } = this.props;
    const { cellInputRendererRegistry } = this.context;
    const {
      metricCalculator,
      metrics,
      isFilterBarShown,
      isSelectingPartition,
      isMenuShown,
      isReady,
      copyOperation,
      focusedFilterBarColumn,
      loadingText,
      loadingScrimProgress,
      loadingSpinnerShown,
      loadingCancelShown,
      loadingBlocksGrid,
      shownColumnTooltip,
      hoverAdvancedFilter,
      shownAdvancedFilter,
      maximizedAdvancedFilter,
      hoverSelectColumn,
      quickFilters,
      advancedFilters,
      searchFilter,
      selectDistinctColumns,

      movedColumns,
      movedRows,

      formatter,
      conditionalFormats,
      conditionalFormatPreview,
      conditionalFormatEditIndex,
      conditionalFormatError,

      columnAlignmentMap,

      sorts,
      reverse,
      customColumns,

      gridSelection,
      isTableDownloading,
      tableDownloadStatus,
      tableDownloadProgress,
      tableDownloadEstimatedTime,

      showSearchBar,
      searchValue,
      selectedSearchColumns,
      invertSearchColumns,

      aggregationSettings,
      selectedAggregation,
      rollupConfig,
      openOptions,
      pendingSavePromise,
      pendingSaveError,
      pendingRowCount,
      pendingDataErrors,
      pendingDataMap,
      toastMessage,
      frozenColumns,
      columnHeaderGroups,
      showOverflowModal,
      showNoPastePermissionModal,
      noPastePermissionError,
      overflowText,
      overflowButtonTooltipProps,
      expandCellTooltipProps,
      hoverTooltipProps,
      isGotoShown,
      gotoRow,
      gotoRowError,
      gotoValueError,
      gotoValueSelectedColumnName,
      gotoValue,
      gotoValueSelectedFilter,
      partitionConfig,
    } = this.state;
    if (!isReady) {
      return null;
    }

    const theme = this.getTheme();
    const { columnHeaderHeight: singleColumnHeaderHeight } = theme;

    const filter = this.getCachedFilter(
      customFilters,
      quickFilters,
      advancedFilters,
      searchFilter
    );

    const userColumnWidths = metricCalculator.getUserColumnWidths();
    const stateOverride = this.getCachedStateOverride(
      model,
      theme,
      hoverSelectColumn,
      isFilterBarShown,
      isSelectingColumn,
      loadingScrimProgress,
      quickFilters,
      advancedFilters,
      sorts,
      reverse,
      rollupConfig,
      isMenuShown
    );
    const top = metrics ? metrics.top : 0;
    const bottom = metrics ? metrics.bottomViewport : 0;
    let left = null;
    let right = null;
    if (onlyFetchVisibleColumns) {
      left = metrics ? metrics.left : 0;
      right = metrics ? metrics.right : 0;
    }
    const isVisible =
      metrics != null && metrics.width > 0 && metrics.height > 0;
    const isRollup = (rollupConfig?.columns?.length ?? 0) > 0;

    const focusField =
      isFilterBarShown && !isQuickFiltersReadOnly
        ? this.getFilterBarInput(
            metrics,
            metricCalculator,
            focusedFilterBarColumn,
            quickFilters,
            advancedFilters
          )
        : null;

    let loadingElement = null;
    if (loadingText != null) {
      const loadingStatus = (
        <div className="iris-grid-loading-status">
          <div
            className={classNames('iris-grid-loading-status-bar', {
              show: loadingSpinnerShown,
            })}
          >
            {loadingText}
          </div>
          <button
            type="button"
            onClick={this.handleCancel}
            className={classNames('iris-grid-btn-cancel', {
              show: loadingCancelShown,
            })}
          >
            <FontAwesomeIcon icon={vsClose} transform="down-1" />
            Cancel
          </button>
        </div>
      );
      const gridY = metrics ? metrics.gridY : 0;
      loadingElement = (
        <div
          className="iris-grid-loading"
          style={loadingBlocksGrid ? { top: gridY } : {}}
        >
          {loadingStatus}
        </div>
      );
    }

    let columnTooltip: React.ReactNode = null;
    if (shownColumnTooltip != null && metrics) {
      columnTooltip = this.getColumnTooltip(shownColumnTooltip, metrics, model);
      // #510 We may need to update the position of the tooltip if it's already opened and columns are resized
      this.tooltip?.update();
    }

    const filterBar = [];
    if (metrics && isFilterBarShown) {
      const metricState = this.getMetricState();

      // Advanced Filter buttons
      const { visibleColumns } = metrics;

      for (let i = 0; i < visibleColumns.length; i += 1) {
        const columnIndex = visibleColumns[i];
        const modelColumn = this.getModelColumn(columnIndex);

        if (modelColumn != null) {
          const isFilterable = model.isFilterable(modelColumn);
          const buttonCoordinates =
            isFilterable && metricState
              ? metricCalculator.getAdvancedFilterButtonCoordinates(
                  columnIndex,
                  metricState,
                  metrics
                )
              : null;
          if (buttonCoordinates != null) {
            const { x, y } = buttonCoordinates;
            const style: CSSProperties = {
              position: 'absolute',
              top: y,
              left: x,
            };
            const advancedFilter = advancedFilters.get(modelColumn);
            const isFilterSet = advancedFilter != null;
            const isFilterVisible =
              columnIndex === hoverAdvancedFilter ||
              columnIndex === focusedFilterBarColumn ||
              isFilterSet;
            const element = (
              <div
                className={classNames('advanced-filter-button-container', {
                  hidden: !isFilterVisible,
                })}
                key={columnIndex}
                style={style}
              >
                {isFilterVisible && (
                  <Button
                    kind="ghost"
                    className={classNames(
                      'btn-link-icon advanced-filter-button',
                      {
                        'filter-set': isFilterSet,
                      }
                    )}
                    onClick={() => {
                      this.setState({
                        shownAdvancedFilter: columnIndex,
                        maximizedAdvancedFilter: null,
                      });
                    }}
                    onContextMenu={event => {
                      this.grid?.handleContextMenu(event);
                    }}
                    onMouseEnter={() => {
                      this.setState({ hoverAdvancedFilter: columnIndex });
                    }}
                    onMouseLeave={() => {
                      this.setState({ hoverAdvancedFilter: null });
                    }}
                  >
                    <div className="fa-layers">
                      <FontAwesomeIcon
                        icon={dhFilterFilled}
                        className="filter-solid"
                      />
                      <FontAwesomeIcon
                        icon={vsFilter}
                        className="filter-light"
                      />
                    </div>
                  </Button>
                )}
              </div>
            );
            filterBar.push(element);
          }
        }
      }
    }
    const advancedFilterMenus = [];
    if (metrics) {
      const {
        gridX,
        visibleColumns,
        allColumnXs,
        allColumnWidths,
        columnHeaderHeight,
      } = metrics;
      for (let i = 0; i < visibleColumns.length; i += 1) {
        const columnIndex = visibleColumns[i];
        const columnX = allColumnXs.get(columnIndex);
        const columnWidth = allColumnWidths.get(columnIndex);
        if (columnX != null && columnWidth != null && columnWidth > 0) {
          const xColumnHeader = gridX + columnX;
          const xFilterBar = gridX + columnX + columnWidth - 20;
          const style: CSSProperties = isFilterBarShown
            ? {
                position: 'absolute',
                top: columnHeaderHeight,
                left: xFilterBar,
                width: 20,
                height: theme.filterBarHeight,
              }
            : {
                position: 'absolute',
                top: 0,
                left: xColumnHeader,
                width: columnWidth,
                height: columnHeaderHeight,
              };
          const modelColumn = this.getModelColumn(columnIndex);
          if (modelColumn != null) {
            const column = model.columns[modelColumn];
            if (column == null) {
              // Grid metrics is likely out of sync with model
              log.warn(
                `Column does not exist at index ${modelColumn} for column array of length ${model.columns.length}`
              );
              // eslint-disable-next-line no-continue
              continue;
            }
            const advancedFilter = advancedFilters.get(modelColumn);
            const { options: advancedFilterOptions } = advancedFilter || {};
            const sort = TableUtils.getSortForColumn(model.sort, column.name);

            const sortDirection = sort ? sort.direction : null;
            if (!isSortDirection(sortDirection)) {
              throw new Error(`Invalid sort direction: ${sortDirection}`);
            }

            const element = (
              <div
                key={columnIndex}
                className="advanced-filter-menu-container"
                style={style}
              >
                <Popper
                  className="advanced-filter-menu-popper"
                  isMaximized={
                    shownAdvancedFilter === columnIndex &&
                    maximizedAdvancedFilter === columnIndex
                  }
                  onEntered={this.getAdvancedMenuOpenedHandler(columnIndex)}
                  onExited={() => {
                    this.handleAdvancedMenuClosed(columnIndex);
                  }}
                  isShown={shownAdvancedFilter === columnIndex}
                  interactive
                  closeOnBlur
                  options={{
                    positionFixed: true,
                  }}
                >
                  {this.getCachedAdvancedFilterMenuActions(
                    model,
                    column,
                    advancedFilterOptions,
                    sortDirection,
                    isSortsReadOnly,
                    formatter,
                    shownAdvancedFilter === columnIndex &&
                      maximizedAdvancedFilter === columnIndex,
                    this.getAdvancedMenuToggleMaximizeHandler(columnIndex)
                  )}
                </Popper>
              </div>
            );
            advancedFilterMenus.push(element);
          }
        }
      }
    }

    const defaultOptionItems = this.getCachedOptionItems(
      onCreateChart !== undefined && model.isChartBuilderAvailable,
      model.isCustomColumnsAvailable,
      model.isFormatColumnsAvailable,
      model.isOrganizeColumnsAvailable,
      model.isRollupAvailable,
      model.isTotalsAvailable || isRollup,
      model.isSelectDistinctAvailable,
      model.isExportAvailable,
      this.toggleFilterBarAction,
      this.toggleSearchBarAction,
      this.toggleGotoRowAction,
      isFilterBarShown,
      showSearchBar,
      canDownloadCsv,
      this.isTableSearchAvailable(),
      isGotoShown,
      advancedSettings.size > 0
    );
    const optionItems = this.getCachedTransformedOptionItems(
      defaultOptionItems,
      transformTableOptions
    );

    const hiddenColumns = this.getCachedHiddenColumns(
      metricCalculator,
      userColumnWidths
    );

    const openOptionsStack = openOptions.map(option => {
      switch (option.type) {
        case OptionType.CHART_BUILDER:
          return (
            <ChartBuilder
              model={model}
              onChange={this.handleChartChange}
              onSubmit={this.handleChartCreate}
              key={OptionType.CHART_BUILDER}
            />
          );
        case OptionType.VISIBILITY_ORDERING_BUILDER:
          return (
            <VisibilityOrderingBuilder
              model={model}
              movedColumns={movedColumns}
              hiddenColumns={hiddenColumns}
              columnHeaderGroups={columnHeaderGroups}
              onColumnVisibilityChanged={this.handleColumnVisibilityChanged}
              onReset={this.handleColumnVisibilityReset}
              onMovedColumnsChanged={this.handleMovedColumnsChanged}
              onColumnHeaderGroupChanged={this.handleHeaderGroupsChanged}
              onFrozenColumnsChanged={this.handleFrozenColumnsChanged}
              key={OptionType.VISIBILITY_ORDERING_BUILDER}
            />
          );
        case OptionType.CONDITIONAL_FORMATTING:
          return (
            <ConditionalFormattingMenu
              rules={conditionalFormats}
              onChange={this.handleConditionalFormatsChange}
              onCreate={this.handleConditionalFormatCreate}
              onSelect={this.handleConditionalFormatEdit}
            />
          );
        case OptionType.CONDITIONAL_FORMATTING_EDIT:
          assertNotNull(model.columns);
          assertNotNull(this.handleConditionalFormatEditorUpdate);
          return (
            <ConditionalFormatEditor
              dh={model.dh}
              columns={model.columns}
              rule={conditionalFormatPreview}
              errorMessage={conditionalFormatError ?? undefined}
              onUpdate={this.handleConditionalFormatEditorUpdate}
              onSave={this.handleConditionalFormatEditorSave}
              onCancel={this.handleConditionalFormatEditorCancel}
            />
          );
        case OptionType.CUSTOM_COLUMN_BUILDER:
          return (
            <CustomColumnBuilder
              model={model}
              customColumns={customColumns}
              onSave={this.handleUpdateCustomColumns}
              onCancel={this.handleMenuBack}
              key={OptionType.CUSTOM_COLUMN_BUILDER}
            />
          );
        case OptionType.ROLLUP_ROWS:
          return (
            <RollupRows
              model={model}
              onChange={this.handleRollupChange}
              config={rollupConfig}
              key={OptionType.ROLLUP_ROWS}
            />
          );
        case OptionType.AGGREGATIONS:
          return (
            <Aggregations
              settings={aggregationSettings}
              isRollup={isRollup}
              availablePlacements={
                isEditableGridModel(model) && model.isEditable
                  ? ['top']
                  : ['top', 'bottom']
              }
              onChange={this.handleAggregationsChange}
              onEdit={this.handleAggregationEdit}
              dh={model.dh}
            />
          );
        case OptionType.AGGREGATION_EDIT:
          return (
            selectedAggregation && (
              <AggregationEdit
                aggregation={selectedAggregation}
                columns={model.originalColumns}
                onChange={this.handleAggregationChange}
              />
            )
          );
        case OptionType.TABLE_EXPORTER:
          return (
            <TableCsvExporter
              model={model}
              name={name}
              userColumnWidths={userColumnWidths}
              movedColumns={movedColumns}
              isDownloading={isTableDownloading}
              tableDownloadStatus={tableDownloadStatus}
              tableDownloadProgress={tableDownloadProgress}
              tableDownloadEstimatedTime={
                tableDownloadEstimatedTime ?? undefined
              }
              onDownload={this.handleDownloadTable}
              onDownloadStart={this.handleDownloadTableStart}
              onCancel={this.handleCancelDownloadTable}
              selection={gridSelection}
              key={OptionType.TABLE_EXPORTER}
            />
          );
        case OptionType.SELECT_DISTINCT:
          return (
            <SelectDistinctBuilder
              model={model}
              selectDistinctColumns={selectDistinctColumns}
              onChange={this.handleSelectDistinctChanged}
            />
          );
        case OptionType.ADVANCED_SETTINGS:
          return (
            <AdvancedSettingsMenu
              items={advancedSettings}
              onChange={onAdvancedSettingsChange}
            />
          );

        default: {
          // Plugin-contributed items render their own page via
          // `configPage`. The page is isolated inside an error
          // boundary so a throwing plugin doesn't tear down the
          // entire grid subtree. Built-in items that hit the default
          // case indicate a programmer error (unhandled enum case).
          const PluginPage = option.configPage;
          if (PluginPage == null) {
            throw Error(`Unexpected option type ${option.type}`);
          }
          return (
            <PluginTableOptionsErrorBoundary
              itemType={String(option.type)}
              key={String(option.type)}
            >
              <PluginPage
                model={model}
                viewState={this.getCachedViewState(
                  this.getCachedHiddenColumnNames(hiddenColumns, model.columns)
                )}
                onBack={this.handleMenuBack}
              />
            </PluginTableOptionsErrorBoundary>
          );
        }
      }
    });

    return (
      <div className="iris-grid" role="presentation">
        <div className="iris-grid-column">
          {children != null && <div className="iris-grid-bar">{children}</div>}
          <CSSTransition
            in={isSelectingPartition}
            timeout={ThemeExport.transitionSlowMs}
            classNames="iris-grid-bar-horizontal"
            onEnter={this.handleAnimationStart}
            onEntered={this.handleAnimationEnd}
            onExit={this.handleAnimationStart}
            onExited={this.handleAnimationEnd}
            mountOnEnter
            unmountOnExit
            nodeRef={this.slideTransitionRef}
          >
            <div
              ref={this.slideTransitionRef}
              className="iris-grid-partition-selector-wrapper iris-grid-bar iris-grid-bar-primary"
            >
              {isPartitionedGridModel(model) && model.isPartitionRequired && (
                <IrisGridPartitionSelector
                  model={model}
                  partitionConfig={partitionConfig}
                  onChange={this.handlePartitionChange}
                />
              )}
            </div>
          </CSSTransition>
          <CSSTransition
            in={showSearchBar}
            timeout={ThemeExport.transitionSlowMs}
            classNames="iris-grid-bar-horizontal"
            onEnter={this.handleAnimationStart}
            onEntered={this.handleAnimationEnd}
            onExit={this.handleAnimationStart}
            onExited={this.handleAnimationEnd}
            mountOnEnter
            unmountOnExit
            nodeRef={this.bottomTransitionRef}
          >
            <div ref={this.bottomTransitionRef} className="iris-grid-bar">
              <CrossColumnSearch
                value={searchValue}
                selectedColumns={selectedSearchColumns}
                invertSelection={invertSearchColumns}
                onChange={this.handleCrossColumnSearch}
                columns={model.columns}
                ref={this.crossColumnRef}
              />
            </div>
          </CSSTransition>
          <Grid
            ref={grid => {
              this.grid = grid;
            }}
            isStickyBottom={!isEditableGridModel(model) || !model.isEditable}
            createEmptySelection={this.getCachedCreateEmptySelection(
              isKeyedGridModel(model)
            )}
            isStuckToBottom={isStuckToBottom}
            isStuckToRight={isStuckToRight}
            metricCalculator={metricCalculator}
            model={model}
            keyHandlers={this.getKeyHandlers()}
            mouseHandlers={this.getMouseHandlers()}
            movedColumns={movedColumns}
            movedRows={movedRows}
            onError={this.handleGridError}
            onViewChanged={this.handleViewChanged}
            onSelectionChanged={this.handleSelectionChanged}
            onSelectionChange={this.handleGridSelectionChange}
            onMovedColumnsChanged={this.handleMovedColumnsChanged}
            renderer={this.renderer}
            cellInputRendererRegistry={
              cellInputRendererRegistry ?? DEFAULT_REGISTRY
            }
            stateOverride={stateOverride}
            theme={theme}
          >
            <IrisGridCellOverflowModal
              isOpen={showOverflowModal}
              text={overflowText}
              onClose={this.handleOverflowClose}
            />
            {isVisible && (
              <IrisGridModelUpdater
                model={model}
                top={top}
                bottom={bottom}
                left={left}
                right={right}
                filter={filter}
                formatter={formatter}
                columnAlignmentMap={columnAlignmentMap}
                sorts={sorts}
                reverse={reverse}
                movedColumns={movedColumns}
                customColumns={customColumns}
                hiddenColumns={hiddenColumns}
                alwaysFetchColumns={this.getAlwaysFetchColumns(
                  alwaysFetchColumns,
                  model.columns,
                  movedColumns,
                  model.floatingLeftColumnCount,
                  model.floatingRightColumnCount,
                  model,
                  this.grid?.state.draggingColumn?.range
                )}
                formatColumns={this.getCachedPreviewFormatColumns(
                  model.dh,
                  model.columns,
                  conditionalFormats,
                  conditionalFormatPreview,
                  // Disable the preview format when we press Back on the format edit page
                  openOptions[openOptions.length - 1]?.type ===
                    OptionType.CONDITIONAL_FORMATTING_EDIT
                    ? conditionalFormatEditIndex ?? undefined
                    : undefined
                )}
                rollupConfig={this.getModelRollupConfig(
                  model.originalColumns,
                  rollupConfig,
                  aggregationSettings
                )}
                totalsConfig={this.getModelTotalsConfig(
                  model.columns,
                  rollupConfig,
                  aggregationSettings
                )}
                selectDistinctColumns={selectDistinctColumns}
                pendingRowCount={pendingRowCount}
                pendingDataMap={pendingDataMap}
                frozenColumns={frozenColumns}
                columnHeaderGroups={columnHeaderGroups}
                partitionConfig={partitionConfig}
                showExtraGroupColumn={this.showExtraGroupColumn}
              />
            )}
            {!isMenuShown && (
              <div
                className="grid-settings-button"
                style={{
                  height: `${singleColumnHeaderHeight}px`,
                  width: `${singleColumnHeaderHeight}px`,
                }}
              >
                <Button
                  kind="ghost"
                  data-testid={`btn-iris-grid-settings-button-${name}`}
                  onClick={this.handleMenu}
                  icon={<FontAwesomeIcon icon={vsMenu} transform="up-1" />}
                  tooltip="Table Options"
                />
              </div>
            )}
            {focusField}
            {loadingElement}
            {filterBar}
            {columnTooltip}
            {advancedFilterMenus}
            {overflowButtonTooltipProps &&
              this.getOverflowButtonTooltip(overflowButtonTooltipProps)}
            {expandCellTooltipProps &&
              this.getExpandCellTooltip(expandCellTooltipProps)}
            {hoverTooltipProps && this.getHoverTooltip(hoverTooltipProps)}
          </Grid>
          <GotoRow
            ref={this.gotoRowRef}
            model={model}
            isShown={isGotoShown}
            gotoRow={gotoRow}
            gotoRowError={gotoRowError}
            gotoValueError={gotoValueError}
            onGotoRowSubmit={this.handleGotoRowSelectedRowNumberSubmit}
            onGotoRowNumberChanged={this.handleGotoRowSelectedRowNumberChanged}
            onClose={this.handleGotoRowClosed}
            onEntering={this.handleAnimationStart}
            onEntered={this.handleAnimationEnd}
            onExiting={() => {
              this.handleAnimationStart();
              this.focus();
            }}
            onExited={this.handleAnimationEnd}
            gotoValueSelectedColumnName={gotoValueSelectedColumnName}
            gotoValue={gotoValue}
            gotoValueFilter={gotoValueSelectedFilter}
            onGotoValueSelectedColumnNameChanged={
              this.handleGotoValueSelectedColumnNameChanged
            }
            onGotoValueSelectedFilterChanged={
              this.handleGotoValueSelectedFilterChanged
            }
            onGotoValueChanged={this.handleGotoValueChanged}
            onGotoValueSubmit={this.handleGotoValueSubmitted}
          />

          <PendingDataBottomBar
            error={pendingSaveError}
            isSaving={pendingSavePromise != null}
            saveTooltip={`Commit (${this.commitAction.shortcut.getDisplayText()})`}
            discardTooltip={`Discard (${this.discardAction.shortcut.getDisplayText()})`}
            pendingDataErrors={pendingDataErrors}
            pendingDataMap={pendingDataMap}
            onEntering={this.handleAnimationStart}
            onEntered={this.handleAnimationEnd}
            onExiting={this.handleAnimationStart}
            onExited={this.handleAnimationEnd}
            onSave={this.handlePendingCommitClicked}
            onDiscard={this.handlePendingDiscardClicked}
          />
          <ToastBottomBar>{toastMessage}</ToastBottomBar>
          <IrisGridCopyHandler
            model={model}
            copyOperation={copyOperation ?? undefined}
            onEntering={this.handleAnimationStart}
            onEntered={this.handleAnimationEnd}
            onExiting={this.handleAnimationStart}
            onExited={this.handleAnimationEnd}
          />
          <TableSaver
            dh={model.dh}
            ref={tableSaver => {
              this.tableSaver = tableSaver;
            }}
            getDownloadWorker={getDownloadWorker}
            onDownloadCompleted={this.handleDownloadCompleted}
            onDownloadCanceled={this.handleDownloadCanceled}
            onDownloadProgressUpdate={this.handleDownloadProgressUpdate}
            isDownloading={
              tableDownloadStatus ===
              TableCsvExporter.DOWNLOAD_STATUS.DOWNLOADING
            }
            formatter={formatter}
          />
        </div>
        <SlideTransition
          in={isMenuShown}
          onEntering={this.handleAnimationStart}
          onEntered={this.handleAnimationEnd}
          onExiting={this.handleAnimationStart}
          onExited={this.handleAnimationEnd}
          mountOnEnter
          unmountOnExit
        >
          <div className="table-sidebar">
            <Stack>
              {[
                <Page
                  key="table-options"
                  title="Table Options"
                  onClose={this.handleMenuClose}
                >
                  <Menu
                    onSelect={i => this.handleMenuSelect(optionItems[i])}
                    items={optionItems}
                  />
                </Page>,
                ...openOptionsStack.map((option, i) => (
                  <Page
                    title={openOptions[i].title}
                    onBack={this.handleMenuBack}
                    onClose={this.handleMenuClose}
                    key={openOptions[i].type}
                  >
                    {option}
                  </Page>
                )),
              ]}
            </Stack>
          </div>
        </SlideTransition>
        <ContextActions actions={this.contextActions} />
        <NoPastePermissionModal
          isOpen={showNoPastePermissionModal}
          onClose={this.handleCloseNoPastePermissionModal}
          errorMessage={noPastePermissionError}
        />
      </div>
    );
  }
}

export default IrisGrid;
