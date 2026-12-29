import { useState } from 'react';
import Checklist from './Checklist';
import FilterCard from '../FilterCard/FilterCard';

const options = [{ id: 'fall', label: 'Fall 2026' }, { id: 'spring', label: 'Spring 2026' }];

export function FormAndFilter() {
  const [selected, setSelected] = useState(['fall']);
  const [filters, setFilters] = useState(['fall']);

  return <div style={{ padding: 24 }}>
    <fieldset className="form-field-group">
      <legend>Assigned cycles</legend>
      <Checklist variant="form" ariaLabel="Assigned cycles" options={options} savedOptions={undefined} selectedIds={selected} onChange={setSelected} />
    </fieldset>
    <FilterCard categories={[{ id: 'cycle', label: 'Cycle', options }]} values={{ cycle: filters }}
      onApply={(_, value) => setFilters(value)} />
  </div>;
}

const longLabelOptions = Array.from({ length: 20 }, (_, index) => ({
  id: String(index + 1),
  label: index === 0 ? 'Alexandria'.repeat(8) : `Person ${index + 1}`,
}));

export function LongLabels() {
  const [selected, setSelected] = useState<string[]>([]);

  return <div style={{ padding: 24 }}>
    <Checklist
      variant="form"
      ariaLabel="People"
      options={longLabelOptions}
      savedOptions={undefined}
      selectedIds={selected}
      onChange={setSelected}
    />
  </div>;
}

const longOptions = Array.from({ length: 63 }, (_, index) => ({ id: String(index), label: `Person ${index + 1}` }));

export function SearchableDynamic({ variant = 'form', containerHeight }: {
  variant?: 'compact' | 'form';
  containerHeight?: number;
}) {
  const [selected, setSelected] = useState<string[]>([]);

  return <div style={{ padding: 24, maxWidth: 400, height: containerHeight, display: 'grid' }}>
    <Checklist options={longOptions} savedOptions={undefined} selectedIds={selected} ariaLabel="People" variant={variant} dynamicItems search onChange={setSelected} />
  </div>;
}
