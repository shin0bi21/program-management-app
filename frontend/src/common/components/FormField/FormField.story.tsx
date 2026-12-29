import { useState } from 'react';
import Checklist from '../Checklist/Checklist';
import FloatingSelect from '../FloatingSelect/FloatingSelect';
import FormField from './FormField';

const options = [{ id: 'fall', label: 'Fall 2026' }, { id: 'spring', label: 'Spring 2026' }];

export function StandardFields() {
  const [selected, setSelected] = useState<string[]>([]);
  const [cycle, setCycle] = useState('fall');

  return <form style={{ padding: 24, maxWidth: 500 }}>
    <FormField id="field-name" label="Name">
      <input id="field-name" defaultValue="Example" />
    </FormField>
    <FormField id="field-date" label="Date">
      <input id="field-date" type="date" defaultValue="2026-10-30" />
    </FormField>
    <FormField id="field-cycle" label="Cycle">
      <FloatingSelect id="field-cycle" value={cycle} options={options} savedOption={undefined} onChange={setCycle} />
    </FormField>
    <fieldset className="form-field-group">
      <legend>Assigned cycles</legend>
      <Checklist
        variant="form"
        ariaLabel="Assigned cycles"
        options={options}
        savedOptions={undefined}
        selectedIds={selected}
        onChange={setSelected}
      />
    </fieldset>
  </form>;
}
