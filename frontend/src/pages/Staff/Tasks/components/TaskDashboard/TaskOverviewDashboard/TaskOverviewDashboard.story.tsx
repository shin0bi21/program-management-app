import { makeTask } from '../../../../../../tests/factories/task';
import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TaskOverviewDashboard from './TaskOverviewDashboard';

/** Displays a scrollable schedule of open tasks from a seeded query. @example <TaskSummary /> */
export function TaskSummary() {
  const [client] = useState(() => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData(['gallery-tasks', 'overview', 'staff-1'], Array.from({ length: 8 }, (_, index) =>
      makeTask({ id: String(index), title: `Workshop ${index + 1}` })));
    return queryClient;
  });

  return <QueryClientProvider client={client}>
    <div style={{ width: 'min(100%, 360px)' }}>
      <TaskOverviewDashboard
        queryKey={['gallery-tasks']}
        staff={{ id: 'staff-1', firstName: 'Zoe', lastName: 'Wilson', name: 'Zoe Wilson', role: 'staff', writable: true }}
      />
    </div>
  </QueryClientProvider>;
}
