import { useState } from 'react';
import TimelineCalendar from '../../../../../../common/components/TimelineCalendar/TimelineCalendar';
import TaskItem from './TaskItem';
import type { Task } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

const staffMember = { id: 'staff-1', firstName: 'Zoe', lastName: 'Wilson', name: 'Zoe Wilson' };
const initialTask = {
  id: 'task-1', title: 'Prepare workshop', details: 'Prepare activities and materials.', category: 'planning_prep',
  categoryLabel: 'Planning / Prep', programId: 'program-1', program: 'Soft Skills', status: 'open',
  schedule: 'in_progress', scheduleLabel: 'In Progress', statusLabel: 'Open',
  startDate: '2026-08-09', dueDate: '2026-08-11',
  staffId: staffMember.id, firstName: staffMember.firstName, lastName: staffMember.lastName,
  writable: true,
} satisfies Task;

/**
 * Displays a task calendar with observable action and range changes for browser tests.
 * @example <InteractiveTaskItem />
 */
export function InteractiveTaskItem() {
  const [task, setTask] = useState(initialTask);
  const [action, setAction] = useState('');
  const [activatedTaskId, setActivatedTaskId] = useState('');
  const [rangeChange, setRangeChange] = useState('');

  return <div style={{ height: '300px', padding: 16 }}>
    <TimelineCalendar
      rows={[staffMember]}
      items={{ [staffMember.id]: [task] }}
      initialDate={'2026-08-09'}
      ariaLabel="Browser-tested task calendar"
      getRowId={item => item.id}
      getItemId={item => item.id}
      getItemRange={item => ({ start: item.startDate, end: item.dueDate })}
      getItemCapabilities={() => ({ draggable: true, resizable: true })}
      renderRow={({ row: item }) => item.name}
      buildItem={({ data: item, calendar }) => <TaskItem calendar={calendar} task={item} onCloseTask={() => setAction('close')} onEdit={() => setAction('edit')} onDelete={() => setAction('delete')} />}
      onItemActivate={({ data: item }) => setActivatedTaskId(item.id)}
      onItemMove={({ nextRange }) => { setRangeChange(`move:${nextRange.start}:${nextRange.end}`); setTask(current => ({ ...current, startDate: nextRange.start, dueDate: nextRange.end })); }}
      onItemResize={({ nextRange }) => { setRangeChange(`resize:${nextRange.start}:${nextRange.end}`); setTask(current => ({ ...current, startDate: nextRange.start, dueDate: nextRange.end })); }}
    />
    <input hidden readOnly data-testid="task-item-action" value={action} />
    <input hidden readOnly data-testid="task-item-activation" value={activatedTaskId} />
    <input hidden readOnly data-testid="task-range-change" value={rangeChange} />
  </div>;
}
