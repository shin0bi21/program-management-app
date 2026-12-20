import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { makeTask } from '../../../../../../tests/factories/task';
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
    <div style={{ width: 'min(100%, 640px)' }}>
      <TaskOverviewDashboard
        queryKey={['gallery-tasks']}
        staff={{ id: 'staff-1', firstName: 'Zoe', lastName: 'Wilson', role: 'staff', writable: true }}
        taskData={{
          data: {
            categories: [],
            statuses: [],
            schedules: [
              { id: 'upcoming', name: 'Upcoming' },
              { id: 'in_progress', name: 'In Progress' },
              { id: 'overdue', name: 'Overdue' },
            ],
          },
          isLoading: false,
          error: null,
          refetch: () => undefined,
        }}
      />
    </div>
  </QueryClientProvider>;
}
