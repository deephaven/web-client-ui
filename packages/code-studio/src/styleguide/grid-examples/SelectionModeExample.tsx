import React, { useMemo, useState } from 'react';
import { Flex, Radio, RadioGroup, Switch } from '@deephaven/components';
import {
  Grid,
  type GridThemeType,
  MockGridModel,
  type SelectionMode,
} from '@deephaven/grid';

function SelectionModeExample(): JSX.Element {
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('single');
  const [autoSelectRow, setAutoSelectRow] = useState(true);
  const [isEditable, setIsEditable] = useState(false);
  const model = useMemo(() => new MockGridModel({ isEditable }), [isEditable]);
  const theme = useMemo<Partial<GridThemeType>>(
    () => ({ autoSelectRow }),
    [autoSelectRow]
  );

  return (
    <Flex direction="column" gap="size-100" width="100%" height="100%">
      <Flex gap="size-300" alignItems="end">
        <RadioGroup
          label="Selection mode"
          orientation="horizontal"
          value={selectionMode}
          onChange={value => setSelectionMode(value as SelectionMode)}
        >
          <Radio value="multiple">Multiple</Radio>
          <Radio value="single">Single</Radio>
          <Radio value="none">None</Radio>
        </RadioGroup>
        <Switch isSelected={autoSelectRow} onChange={setAutoSelectRow}>
          Select whole rows
        </Switch>
        <Switch isSelected={isEditable} onChange={setIsEditable}>
          Editable
        </Switch>
      </Flex>
      <Grid model={model} theme={theme} selectionMode={selectionMode} />
    </Flex>
  );
}

export default SelectionModeExample;
