import { useState } from 'react';
import Dashboard from './Dashboard';

export function Loading() {
  const [loading, setLoading] = useState(false);

  return <div style={{ width: 'min(100%, 360px)' }}>
    <button onClick={() => setLoading(value => !value)}>Toggle loading</button>
    <Dashboard
      title="Notes"
      details={[{ label: 'Notes', value: 20 }]}
      loading={loading}
      loadingLabel="Loading notes…"
      actions={[{ label: '+ Add', disabled: loading, onClick: () => {} }]}
    />
  </div>;
}

/** Shows more values and actions than fit on one row of a narrow card. */
export function NarrowCard() {
  return <div style={{ width: 360 }}>
    <Dashboard
      title="Program Overview"
      details={[
        { label: 'Cycle', value: 'Fall and Winter 2026' },
        { label: 'Enrollment', value: 12 },
        { label: 'Average attendance', value: '75%' },
      ]}
      actions={[
        { label: 'Manage Enrollments', onClick: () => {} },
        { label: 'Attendance Report', onClick: () => {} },
      ]}
    />
  </div>;
}
