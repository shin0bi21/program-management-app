import { Temporal } from 'temporal-polyfill';
import Button from '../../../../../../common/components/Button/Button';
import { formatShortDateRange, getDate } from '../../../../../../common/utils/date';
import { Dashboard } from '../../../../../../common/components/Dashboard/Dashboard';
import useOpenModal from '../../../../../../common/components/Modal/hooks/useOpenModal';
import Modal, { type ModalContentProps } from '../../../../../../common/components/Modal/Modal';
import type { StaffReference } from '../../../../../../../../backend/src/common/referenceData/staff/contracts/staffReferenceData.schemas';
import MessageOverlay from '../../../../../../common/components/MessageOverlay/MessageOverlay';
import type { ReferenceDataQuery } from '../../../../../../common/features/referenceData/hooks/useReferenceData';
import useTaskOverviewData from './hooks/useTaskOverviewData';
import type { Task, TaskReferenceData } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import './TaskOverviewDashboard.css';

interface TaskOverviewDashboardProps {
  queryKey: readonly unknown[];
  staff: StaffReference | null;
  ready?: boolean;
  taskData: ReferenceDataQuery<TaskReferenceData> & { refetch: () => void };
}

const TASK_BREAKDOWN_SECTIONS = [
  { schedule: 'upcoming', tone: 'info', emptyMessage: 'No upcoming tasks.' },
  { schedule: 'in_progress', tone: 'warning', emptyMessage: 'No tasks in progress.' },
  { schedule: 'overdue', tone: 'danger', emptyMessage: 'No overdue tasks.' },
] as const;

type TaskBreakdownSection = typeof TASK_BREAKDOWN_SECTIONS[number] & { label: string; tasks: readonly Task[] };

interface TaskBreakdownProps {
  title: string;
  openCount: number;
  sections: readonly TaskBreakdownSection[];
}

/**
 * Summarizes the selected staff member’s open tasks and groups them by schedule in the breakdown.
 * @param props - Shared staff context, query namespace, and task reference lookup used for schedule labels.
 * @example <TaskOverviewDashboard queryKey={['tasks']} staff={staff} taskData={taskData} />
 */
export default function TaskOverviewDashboard({
  queryKey, staff, ready = true, taskData,
}: TaskOverviewDashboardProps) {
  const staffId = staff?.id ?? null;
  const { tasks, loading: tasksLoading, error: taskError, retry: retryTasks } = useTaskOverviewData(queryKey, staffId);

  const schedules = taskData.data?.schedules;
  const sections = TASK_BREAKDOWN_SECTIONS.flatMap(section => {
    const option = schedules?.find(schedule => schedule.id === section.schedule);
    if (!option?.name) return [];

    return [{ ...section, label: option.name, tasks: tasks.filter(task => task.schedule === section.schedule) }];
  });
  const hasScheduleOptions = sections.length === TASK_BREAKDOWN_SECTIONS.length;
  const scheduleUnavailable = Boolean(staffId && !taskData.isLoading && (taskData.error || !hasScheduleOptions));
  const scheduleErrorTitle = scheduleUnavailable ? 'Task schedule labels unavailable' : null;
  const errorTitle = taskError ? 'Task overview unavailable' : scheduleErrorTitle;
  const loading = !ready || tasksLoading || Boolean(staffId && taskData.isLoading);
  const unavailable = !staffId || loading || Boolean(errorTitle);
  const openModal = useOpenModal(unavailable ? undefined : staffId ?? undefined);

  const details = [
    { label: 'Open', value: staffId && !taskError ? tasks.length : null },
    ...(hasScheduleOptions ? sections.map(section => ({
      label: section.label,
      tone: section.tone,
      value: unavailable ? null : section.tasks.length,
    })) : []),
  ];

  return <Dashboard
      title="Task Overview"
      className="task-overview"
      loading={loading}
      details={details}
      action={<Button
        size="sm"
        variant="secondary"
        aria-haspopup="dialog"
        disabled={unavailable}
        onClick={() => {
          if (staff) openModal(TaskBreakdownModal, {
            title: `${staff.firstName} ${staff.lastName}`,
            openCount: tasks.length,
            sections,
          });
        }}
      >See Breakdown</Button>}
    >
      {!staffId && <p className="empty">Select a staff member to view their tasks.</p>}
      {errorTitle && <MessageOverlay inline messages={[{
        message: errorTitle,
        details: taskError ?? undefined,
        action: { label: 'Retry', onClick: taskError ? retryTasks : taskData.refetch },
      }]} />}
    </Dashboard>;
}

/** Presents the breakdown for the staff member supplied at opening. */
function TaskBreakdownModal(data: TaskBreakdownProps) {
  return <Modal data={data} title={data.title} maxWidth="560px" content={TaskBreakdown} />;
}

/**
 * Shows summary counts and grouped task rows, emphasizing tasks due by the end of the local week.
 * @param props - Open task count and schedule groups in summary order.
 * @example <TaskBreakdown data={summary} />
 */
function TaskBreakdown({ data: { openCount, sections } }: ModalContentProps<TaskBreakdownProps, never>) {
  const today = getDate();
  const date = Temporal.PlainDate.from(today);
  const weekEnd = date.add({ days: 7 - date.dayOfWeek }).toString();

  return <div className="task-breakdown">
    <dl className="report" aria-label="Task summary">
      <div><dt className="text-muted">Open</dt><dd>{openCount}</dd></div>
      {sections.map(({ schedule, label, tone, tasks }) => {
        const color = `text-${tone}`;

        return <div key={schedule}><dt className={color}>{label}</dt><dd className={color}>{tasks.length}</dd></div>;
      })}
    </dl>
    <div className="task-lists">
      {sections.map(({ schedule, label, tone, emptyMessage, tasks }) => <section
        key={schedule}
        className={`task-section ${schedule}`}
        aria-label={label}
      >
        <h3 className={`text-${tone}`}>{label}</h3>
        {tasks.length ? <ul>
          {tasks.map(task => {
            const dueThisWeek = schedule !== 'overdue' && task.dueDate >= today && task.dueDate <= weekEnd;

            return <li key={task.id}>
              <div className="task-description">
                <strong>{task.title}</strong>
                <span>{task.categoryLabel}</span>
              </div>
              <span className={`task-date text-${tone}${dueThisWeek ? ' due-this-week' : ''}`}
              >{formatShortDateRange(task.startDate, task.dueDate)}</span>
            </li>;
          })}
        </ul> : <p>{emptyMessage}</p>}
      </section>)}
    </div>
  </div>;
}
