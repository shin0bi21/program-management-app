import { useState } from 'react';

import MessageOverlay from './MessageOverlay';

export function LayerMessage() {
  const [refreshing, setRefreshing] = useState(false);
  return <MessageOverlay messages={[{
    message: 'This table’s data is out of order.',
    severity: 'warning',
    action: { label: 'Refresh', onClick: () => setRefreshing(true), disabled: refreshing },
  }]} />;
}
