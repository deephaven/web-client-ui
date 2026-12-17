import React, { useMemo, useState } from 'react';
import { LoadingOverlay, Option, Select } from '@deephaven/components';
import { IrisGrid, TOTALS_LAYOUTS } from '@deephaven/iris-grid';
import {
  DEFAULT_TABLE,
  SCENARIOS,
  VARIANT_NUMBERS,
  VARIANTS,
  useTableModels,
} from './totalsMockupData';
import './TotalsLayoutMockup.css';

export function TotalsLayoutMockup(): JSX.Element {
  const [scenario, setScenario] = useState('mixed');
  const [placement, setPlacement] = useState('top');
  const tableName = SCENARIOS[scenario].table ?? DEFAULT_TABLE;
  const tableNames = useMemo(
    () => TOTALS_LAYOUTS.map(() => tableName),
    [tableName]
  );
  const { models, error } = useTableModels(tableNames);

  const settings = useMemo(
    () =>
      TOTALS_LAYOUTS.map(({ key }) => ({
        aggregations: SCENARIOS[scenario].aggregations,
        showOnTop: placement === 'top',
        layout: key,
      })),
    [scenario, placement]
  );

  return (
    <div className="totals-layout-mockup">
      <div className="mockup-toolbar">
        <h1>DH-22218: table aggregations in a single row</h1>
        <div>
          <label htmlFor="mockup-scenario">Aggregations</label>
          <Select id="mockup-scenario" value={scenario} onChange={setScenario}>
            {Object.entries(SCENARIOS).map(([key, { title }]) => (
              <Option key={key} value={key}>
                {title}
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
      </div>
      {models == null ? (
        <LoadingOverlay errorMessage={error} isLoading={error == null} />
      ) : (
        <div className="mockup-variants">
          {TOTALS_LAYOUTS.map(({ key, title }, i) => (
            <section className="mockup-variant" key={key} data-variant={key}>
              <h2>
                {VARIANT_NUMBERS[i]}. {title}
              </h2>
              <span className="mockup-source">{VARIANTS[key].source}</span>
              <p>{VARIANTS[key].note}</p>
              <div className="mockup-grid">
                <IrisGrid
                  // Aggregation settings are only read when the grid mounts
                  key={`${scenario}-${placement}`}
                  model={models[i]}
                  name={`${tableName}-${key}`}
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

export default TotalsLayoutMockup;
