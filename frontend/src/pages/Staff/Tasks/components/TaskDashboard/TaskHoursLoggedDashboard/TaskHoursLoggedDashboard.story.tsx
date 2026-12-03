import TaskHoursLoggedDashboard from './TaskHoursLoggedDashboard';

/** Displays the unselected logged-hours dashboard. @example <LoggedHours /> */
export function LoggedHours() {
  return <div style={{ width: 'min(100%, 360px)' }}>
    <TaskHoursLoggedDashboard
      task={null}
      canWrite
      onLogHours={() => {}}
    />
  </div>;
}
