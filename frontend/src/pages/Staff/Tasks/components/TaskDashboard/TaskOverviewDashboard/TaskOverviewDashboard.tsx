import { Temporal } from 'temporal-polyfill';
import { useEffect, useState } from 'react';
import Button from '../../../../../../common/components/Button/Button';
import { formatShortDateRange, getDate } from '../../../../../../common/utils/date';
import { Dashboard } from '../../../../../../common/components/Dashboard/Dashboard';
import Modal from '../../../../../../common/components/Modal/Modal';
import type { StaffReference } from '../../../../../../../../backend/src/contracts/referenceData/referenceData.schemas';
import usePageMessageReporter from '../../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import UnavailableState from '../../../../../../common/components/UnavailableState/UnavailableState';
import useTaskOverviewData from './hooks/useTaskOverviewData';
import type { Task } from '../../../../../../../../backend/src/contracts/staff/tasks/task.schemas';
import './TaskOverviewDashboard.css';

interface TaskOverviewDashboardProps {
  queryKey: readonly unknown[];
  staff: StaffReference | null;
}

const TASK_BREAKDOWN_SECTIONS = [
  { schedule: 'upcoming', label: 'Upcoming', emptyMessage: 'No upcoming tasks.' },
  { schedule: 'in_progress', label: 'In Progress', emptyMessage: 'No tasks in progress.' },
  { schedule: 'overdue', label: 'Overdue', emptyMessage: 'No overdue tasks.' },
] as const;

type TaskBreakdownSection = typeof TASK_BREAKDOWN_SECTIONS[number] & { tasks: readonly Task[] };

interface TaskBreakdownProps {
  openCount: number;
  sections: readonly TaskBreakdownSection[];
}

/**
 * Summarizes the selected staff member’s open tasks and groups them by schedule in the breakdown.
 * @param props - Shared staff context and query namespace.
 * @example <TaskOverviewDashboard queryKey={['tasks']} staff={staff} />
 */
export default function TaskOverviewDashboard({
  queryKey, staff,
}: TaskOverviewDashboardProps) {
  const staffId = staff?.id ?? null;
  const { tasks, loading, error, retry: onRetry } = useTaskOverviewData(queryKey, staffId);
  usePageMessageReporter(undefined, error, { label: 'Retry', onClick: onRetry });

  const [openStaffId, setOpenStaffId] = useState<string | null>(null);
  const unavailable = !staffId || loading || Boolean(error);
  useEffect(() => setOpenStaffId(null), [staffId, unavailable]);

  const sections = TASK_BREAKDOWN_SECTIONS.map(section => ({
    ...section,
    tasks: tasks.filter(task => task.schedule === section.schedule),
  }));
  const details = [
    { label: 'Open', value: tasks.length },
    ...sections.map(({ label, tasks }) => ({ label, value: tasks.length })),
  ];

  return <>
    <Dashboard
      title="Task Overview"
      className="dashboard--short task-overview-dashboard"
      loading={loading}
      details={details.map(({ label, value }) => ({ label, value: unavailable ? null : value }))}
      action={<Button
        size="sm"
        variant="secondary"
        aria-haspopup="dialog"
        disabled={unavailable}
        onClick={() => setOpenStaffId(staffId)}
      >See Breakdown</Button>}
    >
      {!staffId && <p className="dashboard__empty">Select a staff member to view their tasks.</p>}
      {error && <UnavailableState compact title="Task overview unavailable" onRetry={onRetry} />}
    </Dashboard>
    {staff && !unavailable && openStaffId === staff.id && <Modal
      isOpen
      title={`${staff.firstName} ${staff.lastName}`}
      onClose={() => setOpenStaffId(null)}
      maxWidth="560px"
    >
      <TaskBreakdown openCount={tasks.length} sections={sections} />
    </Modal>}
  </>;
}

/**
 * Shows summary counts and grouped task rows, emphasizing tasks due by the end of the local week.
 * @param props - Open task count and schedule groups in summary order.
 * @example <TaskBreakdown openCount={3} sections={sections} />
 */
function TaskBreakdown({ openCount, sections }: TaskBreakdownProps) {
  const today = getDate();
  const date = Temporal.PlainDate.from(today);
  const weekEnd = date.add({ days: 7 - date.dayOfWeek }).toString();

  return <>
    <dl className="task-overview-dashboard__report" aria-label="Task summary">
      <div><dt>Open</dt><dd>{openCount}</dd></div>
      {sections.map(({ schedule, label, tasks }) => <div key={schedule} className={`task-overview-dashboard__report-${schedule}`}>
        <dt>{label}</dt><dd>{tasks.length}</dd>
      </div>)}
    </dl>
    <div className="task-overview-dashboard__task-lists">
      {sections.map(({ schedule, label, emptyMessage, tasks }) => <section
        key={schedule}
        className={`task-overview-dashboard__task-section task-overview-dashboard__task-section--${schedule}`}
        aria-label={label}
      >
        <h3>{label}</h3>
        {tasks.length ? <ul>
          {tasks.map(task => {
            const dueThisWeek = schedule !== 'overdue' && task.dueDate >= today && task.dueDate <= weekEnd;

            return <li key={task.id}>
              <div className="task-overview-dashboard__task-description">
                <strong>{task.title}</strong>
                <span>{task.categoryLabel}</span>
              </div>
              <span className={dueThisWeek
                ? 'task-overview-dashboard__task-date task-overview-dashboard__task-date--due-this-week'
                : 'task-overview-dashboard__task-date'}
              >{formatShortDateRange(task.startDate, task.dueDate)}</span>
            </li>;
          })}
        </ul> : <p>{emptyMessage}</p>}
      </section>)}
    </div>
  </>;
}
