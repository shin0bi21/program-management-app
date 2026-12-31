import { useQuery } from '@tanstack/react-query';

import { getAssignedTasks } from '../../../../api/tasks.api';
import type { Task } from '../../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

/**
 * Loads complete overview tasks for the selected staff member.
 * @param taskQueryKey - Page namespace for staff overview queries.
 * @param staffId - Selected staff ID; null disables the request.
 * @example useTaskOverviewData(['tasks'], staffId).tasks
 */
export default function useTaskOverviewData(
  taskQueryKey: readonly unknown[],
  staffId: Task['staffId'] | null,
) {
  const query = useQuery({
    queryKey: [...taskQueryKey, 'overview', staffId],
    enabled: Boolean(staffId),
    queryFn: ({ signal }) => getAssignedTasks(staffId!, { signal }),
  });

  return {
    tasks: query.data,
    loading: query.isLoading,
    error: query.error,
    retry: query.refetch,
  };
}
