import { useState } from 'react';

import PageMessageOverlay from './PageMessageOverlay';

export function PageMessagesStory() {
  const [refreshing, setRefreshing] = useState(false);
  return <div style={{ position: 'relative', height: 400 }}>
    <PageMessageOverlay messages={[
      {
        message: 'This table’s data is out of order.',
        severity: 'warning',
        action: { label: 'Refresh', disabled: refreshing, onClick: () => setRefreshing(true) },
      },
    ]} />
  </div>;
}
