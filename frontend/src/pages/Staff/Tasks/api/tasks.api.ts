import { apiClient, type RequestOptions } from '../../../../http/client';
import type { SetTaskInput, Task, TaskFilters, TaskReferenceData } from '../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

/**
 * Loads open tasks assigned to accessible staff.
 * @param staffId - Staff member whose tasks are requested.
 * @param opts - Request cancellation options from the consuming query.
 * @example getAssignedTasks('staff-1', { signal })
 */
export function getAssignedTasks(staffId: Task['staffId'], opts?: RequestOptions): Promise<Task[]> {
  const params = new URLSearchParams({ staffId });
  return apiClient.get<Task[]>(`/tasks/assigned?${params}`, opts);
}

/**
 * Loads shared task categories and displayed statuses.
 * @param opts - Request cancellation options from the page reference query.
 * @example getTaskReferenceData({ signal })
 */
export function getTaskReferenceData(opts?: RequestOptions): Promise<TaskReferenceData> {
  return apiClient.get<TaskReferenceData>('/tasks/reference-data', opts);
}

/**
 * Creates a task or updates an existing task's provided fields and returns the complete saved task.
 * @param input - Full task fields on create, or fields to change on edit.
 * @param id - Existing task ID; omit to create.
 * @example setTask({ startDate: '2026-08-10', dueDate: '2026-08-12' }, 'task-1') // moves only the task dates
 */
export function setTask(input: SetTaskInput, id?: Task['id']): Promise<Task>;
export function setTask(input: Partial<SetTaskInput>, id: Task['id']): Promise<Task>;
export function setTask(input: SetTaskInput | Partial<SetTaskInput>, id?: Task['id']): Promise<Task> {
  return id ? apiClient.patch<Task>(`/tasks/${id}`, input) : apiClient.post<Task>('/tasks', input);
}

/**
 * Opens or closes a task and returns the complete saved task.
 * @param id - Task to reopen or close.
 * @param status - Requested status, validated by the backend.
 * @example setTaskStatus('task-1', 'closed')
 */
export function setTaskStatus(id: Task['id'], status: Task['status']): Promise<Task> {
  return apiClient.patch<Task>(`/tasks/${id}/status`, { status });
}

/**
 * Deletes a task after the backend verifies access.
 * @param id - Task to delete.
 * @example deleteTask('task-1')
 */
export function deleteTask(id: Task['id']): Promise<void> {
  return apiClient.delete<void>(`/tasks/${id}`);
}

/**
 * Serializes applied task controls for table and calendar requests.
 * @param params - Endpoint parameters to extend with nonempty filters.
 * @param filters - Applied page search and selected filter IDs.
 * @example applyTaskFilters(params, filters) // adds selected cycleIds without changing range or cursor
 */
export function applyTaskFilters(params: URLSearchParams, filters: TaskFilters): void {
  if (filters.cycleIds.length) params.set('cycleIds', filters.cycleIds.join(','));
  if (filters.staffIds.length) params.set('staffIds', filters.staffIds.join(','));
  if (filters.programIds.length) params.set('programIds', filters.programIds.join(','));
  if (filters.categories.length) params.set('categories', filters.categories.join(','));
  if (filters.statuses.length) params.set('statuses', filters.statuses.join(','));
  if (filters.search) params.set('search', filters.search);
}
