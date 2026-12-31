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
