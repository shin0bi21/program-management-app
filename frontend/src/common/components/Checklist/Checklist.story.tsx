import { useState } from 'react';
import Checklist from './Checklist';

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

export function SearchableDynamic({ containerHeight }: { containerHeight?: number }) {
  const [selected, setSelected] = useState<string[]>([]);

  return <div style={{ padding: 24, maxWidth: 400, height: containerHeight, display: 'grid' }}>
    <Checklist options={longOptions} savedOptions={undefined} selectedIds={selected} ariaLabel="People" variant="form" search onChange={setSelected} />
  </div>;
}
