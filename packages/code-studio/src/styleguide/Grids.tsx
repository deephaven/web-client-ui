import React, { type ReactElement, useState } from 'react';
import {
  Grid,
  type GridThemeType,
  MockGridModel,
  MockTreeGridModel,
  ThemeContext,
} from '@deephaven/grid';
import { IrisGrid } from '@deephaven/iris-grid';
import { useApi } from '@deephaven/jsapi-bootstrap';
import { Flex } from '@deephaven/components';
import MockIrisGridTreeModel from './MockIrisGridTreeModel';
import StaticExample from './grid-examples/StaticExample';
import QuadrillionExample from './grid-examples/QuadrillionExample';
import TreeExample from './grid-examples/TreeExample';
import AsyncExample from './grid-examples/AsyncExample';
import DataBarExample from './grid-examples/DataBarExample';
import PluginErrorExample from './grid-examples/PluginErrorExample';
import SelectionModeExample from './grid-examples/SelectionModeExample';
import SampleSection from './SampleSection';
import { SAMPLE_SECTION_E2E_IGNORE } from './constants';

function Grids(): ReactElement {
  const dh = useApi();
  const [irisGridModel] = useState(
    new MockIrisGridTreeModel(dh, new MockTreeGridModel())
  );
  const [irisGridCompactModel] = useState(
    new MockIrisGridTreeModel(dh, new MockTreeGridModel())
  );
  const [irisGridSpaciousModel] = useState(
    new MockIrisGridTreeModel(dh, new MockTreeGridModel())
  );
  const [model] = useState(new MockGridModel());
  const [theme] = useState<Partial<GridThemeType>>({
    autoSelectRow: true,
  });
  const [contextTheme] = useState<Partial<GridThemeType>>({
    rowHeight: 40,
  });
  return (
    <div>
      <ThemeContext.Provider value={contextTheme}>
        <h2 className="ui-title">Grid</h2>
        <SampleSection name="grids-grid" component={Flex}>
          <Grid model={model} theme={theme} />
        </SampleSection>
        <h2 className="ui-title">Static Data</h2>
        <SampleSection name="grids-static" component={Flex} height={200}>
          <StaticExample />
        </SampleSection>
        <h2 className="ui-title">Data Bar</h2>
        <SampleSection name="grids-data-bar" component={Flex} height={500}>
          <DataBarExample />
        </SampleSection>
        <h2 className="ui-title">Quadrillion rows and columns</h2>
        <SampleSection
          name="grids-quadrillion"
          component={Flex}
          position="relative"
          height={500}
        >
          <QuadrillionExample />
        </SampleSection>
        <h2 className="ui-title">Async example</h2>
        <SampleSection
          name="grids-async"
          component={Flex}
          position="relative"
          height={500}
        >
          <AsyncExample />
        </SampleSection>
        <h2 className="ui-title">Selection Mode</h2>
        {/* Covered by the selection mode e2e tests rather than a screenshot */}
        <SampleSection
          name="grids-selection-mode"
          className={SAMPLE_SECTION_E2E_IGNORE}
          component={Flex}
          height={500}
        >
          <SelectionModeExample />
        </SampleSection>
        <h2 className="ui-title">Tree Grid</h2>
        <SampleSection name="grids-tree" component={Flex} height={500}>
          <TreeExample />
        </SampleSection>
        <h2 className="ui-title">Iris Grid</h2>
        <SampleSection name="grids-iris" component={Flex} height={500}>
          <IrisGrid model={irisGridModel} density="regular" />
        </SampleSection>
        <h2 className="ui-title">Iris Grid Compact</h2>
        <SampleSection name="grids-iris-compact" component={Flex} height={500}>
          <IrisGrid model={irisGridCompactModel} density="compact" />
        </SampleSection>
        <h2 className="ui-title">Iris Grid Spacious</h2>
        <SampleSection name="grids-iris-spacious" component={Flex} height={500}>
          <IrisGrid model={irisGridSpaciousModel} density="spacious" />
        </SampleSection>
        {/* e2e-only: exercises PluginTableOptionsErrorBoundary. Hidden from
            the section-count snapshot test via SAMPLE_SECTION_E2E_IGNORE. */}
        <SampleSection
          name="grids-iris-plugin-error"
          className={SAMPLE_SECTION_E2E_IGNORE}
          component={Flex}
          height={500}
        >
          <PluginErrorExample />
        </SampleSection>
      </ThemeContext.Provider>
    </div>
  );
}

export default Grids;
