import { useState } from 'react';

import MessageOverlay from './MessageOverlay';

export function PageMessagesStory() {
  const [refreshing, setRefreshing] = useState(false);
  return <div style={{ padding: 16 }}>
    <MessageOverlay inline dismissLabel="Dismiss page messages" messages={[{
      message: 'This table’s data is out of order.',
      severity: 'warning',
      action: { label: 'Refresh', onClick: () => setRefreshing(true), disabled: refreshing },
    }]} />
  </div>;
}
