import React, { useMemo, useState } from 'react';
import { Button, LoadingOverlay, Option, Select } from '@deephaven/components';
import {
  type Aggregation,
  getTotalsRows,
  IrisGrid,
  TOTALS_LAYOUTS,
  type TotalsLabelStyle,
  type TotalsLayout,
} from '@deephaven/iris-grid';
import {
  DEFAULT_TABLE,
  SCENARIOS,
  VARIANT_NUMBERS,
  VARIANTS,
  useTableModels,
} from './totalsMockupData';
import './TotalsLayoutMockup.css';

const SCENARIO_KEYS = Object.keys(SCENARIOS);

/** Approximate grid sizes, so each grid shows its totals and a few data rows */
const HEADER_HEIGHT = 32;
const ROW_HEIGHT = 20;
const CAPTION_HEIGHT = 12;
const DATA_ROWS = 3;
const SCROLL_BAR_HEIGHT = 14;

function getGridHeight(
  aggregations: readonly Aggregation[],
  layout: TotalsLayout,
  labelStyle: TotalsLabelStyle
): number {
  const operationMap: Record<string, Aggregation['operation'][]> = {};
  aggregations.forEach(({ operation, selected }) =>
    selected.forEach(name => {
      operationMap[name] = [...(operationMap[name] ?? []), operation];
    })
  );
  const rowCount = getTotalsRows({
    operationMap,
    operationOrder: aggregations.map(({ operation }) => operation),
    layout,
    labelStyle,
  }).length;
  const captionHeight =
    layout === 'caption' && labelStyle !== 'none'
      ? rowCount * CAPTION_HEIGHT
      : 0;
  return (
    HEADER_HEIGHT +
    (rowCount + DATA_ROWS) * ROW_HEIGHT +
    captionHeight +
    SCROLL_BAR_HEIGHT
  );
}

/** Every aggregations option for one variant, stacked for screenshots */
export function TotalsLayoutByVariant(): JSX.Element {
  const [layout, setLayout] = useState<TotalsLayout>('inline-grouped');
  const [placement, setPlacement] = useState('top');
  // ?labels=symbol or ?labels=none sets the starting label style
  const [initialLabels] = useState(() =>
    new URLSearchParams(window.location.search).get('labels')
  );
  const [isLabelsShown, setIsLabelsShown] = useState(initialLabels !== 'none');
  const [isSymbols, setIsSymbols] = useState(initialLabels === 'symbol');
  let labelStyle: TotalsLabelStyle = isSymbols ? 'symbol' : 'full';
  if (!isLabelsShown) {
    labelStyle = 'none';
  }
  const tableNames = useMemo(
    () => SCENARIO_KEYS.map(key => SCENARIOS[key].table ?? DEFAULT_TABLE),
    []
  );
  const { models, error } = useTableModels(tableNames);
  const settings = useMemo(
    () =>
      SCENARIO_KEYS.map(key => ({
        aggregations: SCENARIOS[key].aggregations,
        showOnTop: placement === 'top',
        layout,
        labelStyle,
      })),
    [layout, placement, labelStyle]
  );
  const variantIndex = TOTALS_LAYOUTS.findIndex(({ key }) => key === layout);

  return (
    <div className="totals-layout-mockup totals-layout-by-variant">
      <div className="mockup-toolbar">
        <h1>DH-22218: table aggregations in a single row</h1>
        <div>
          <label htmlFor="mockup-variant">Variant</label>
          <Select
            id="mockup-variant"
            value={layout}
            onChange={value => setLayout(value as TotalsLayout)}
          >
            {TOTALS_LAYOUTS.map(({ key, title }, i) => (
              <Option key={key} value={key}>
                {`${VARIANT_NUMBERS[i]}. ${title}`}
              </Option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="mockup-placement">Placement</label>
          <Select
            id="mockup-placement"
            value={placement}
            onChange={setPlacement}
          >
            <Option value="top">Top</Option>
            <Option value="bottom">Bottom</Option>
          </Select>
        </div>
        <div className="mockup-label-buttons">
          <Button
            kind="tertiary"
            onClick={() => setIsLabelsShown(!isLabelsShown)}
          >
            {isLabelsShown ? 'Hide labels' : 'Show labels'}
          </Button>
          <Button
            kind="tertiary"
            disabled={!isLabelsShown}
            onClick={() => setIsSymbols(!isSymbols)}
          >
            {isSymbols ? 'Use full labels' : 'Use symbols'}
          </Button>
        </div>
        <p className="mockup-variant-note">
          <strong>
            {VARIANT_NUMBERS[variantIndex]}.{' '}
            {TOTALS_LAYOUTS[variantIndex].title}
          </strong>{' '}
          {VARIANTS[layout].note}
        </p>
      </div>
      {models == null ? (
        <LoadingOverlay errorMessage={error} isLoading={error == null} />
      ) : (
        <div className="mockup-scenarios">
          {SCENARIO_KEYS.map((key, i) => (
            <section className="mockup-variant" key={key} data-scenario={key}>
              <h2>{SCENARIOS[key].title}</h2>
              <div
                className="mockup-grid"
                style={{
                  height: getGridHeight(
                    SCENARIOS[key].aggregations,
                    layout,
                    labelStyle
                  ),
                }}
              >
                <IrisGrid
                  // Aggregation settings are only read when the grid mounts
                  key={`${layout}-${placement}-${labelStyle}`}
                  model={models[i]}
                  name={`${key}-${layout}`}
                  aggregationSettings={settings[i]}
                />
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default TotalsLayoutByVariant;
