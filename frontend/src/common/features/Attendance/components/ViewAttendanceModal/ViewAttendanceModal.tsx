import { useEffect, useMemo, useRef, useState } from 'react';
import { BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, Tooltip } from 'chart.js';
import type { AttendanceGroup, AttendanceYouth, SessionAttendance } from '../../../../../../../backend/src/common/contracts/attendance.schemas';
import { sessionTypeSchema } from '../../../../../../../backend/src/common/contracts/validation/programming';
import Button from '../../../../components/Button/Button';
import Modal, { type ModalContentProps } from '../../../../components/Modal/Modal';
import { formatCompactPersonName } from '../../../../utils/name';
import './ViewAttendanceModal.css';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Legend, Tooltip);

const sessionTypes = sessionTypeSchema.options;
const colors = {
  Regular: '#2563a6',
  'Guest Speaker': '#b77912',
  'Field Trip': '#15803d',
} satisfies Record<SessionAttendance['sessionType'], string>;

/** Opens the selected group's attendance summary using its dashboard data. */
export default function ViewAttendanceModal({ attendance }: { attendance: AttendanceGroup }) {
  const { program, cycle } = attendance.programCycle;
  return <Modal data={attendance} title={`${cycle ?? program} Attendance Report`} maxWidth="1000px" content={AttendanceSummary} />;
}

/**
 * Counts each completed, uncancelled session marked present or late once for its type.
 * @example A present Regular session and a late Field Trip produce a total of two.
 */
function summarizeYouth({ id, firstName, lastName, sessions }: AttendanceYouth) {
  const counts: Record<SessionAttendance['sessionType'], number> = { Regular: 0, 'Guest Speaker': 0, 'Field Trip': 0 };
  let total = 0;
  for (const session of sessions) {
    if (!session.completed || session.cancelledAt !== null) continue;
    if (session.status !== 'present' && session.status !== 'late') continue;

    counts[session.sessionType] += 1;
    total += 1;
  }
  return { id, name: formatCompactPersonName(firstName, lastName), counts, total };
}

/** Displays the same ordered counts as a stacked chart and an accessible table. */
function AttendanceSummary({ data }: ModalContentProps<AttendanceGroup, never>) {
  const [view, setView] = useState<'Bar chart' | 'Table'>('Bar chart');
  const canvas = useRef<HTMLCanvasElement>(null);
  const rows = useMemo(() => data.youth.map(summarizeYouth), [data.youth]);

  useEffect(() => {
    if (view !== 'Bar chart' || !canvas.current) return;
    const chart = new Chart(canvas.current, {
      type: 'bar',
      data: {
        labels: rows.map(row => row.name),
        datasets: sessionTypes.map(type => ({
          label: type,
          data: rows.map(row => row.counts[type]),
          backgroundColor: colors[type],
          maxBarThickness: 56,
        })),
      },
      options: {
        indexAxis: 'y',
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } },
        scales: {
          y: { stacked: true, grid: { display: false }, ticks: { autoSkip: false } },
          x: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: 'Sessions attended' } },
        },
      },
    });
    return () => chart.destroy();
  }, [rows, view]);

  if (!rows.length) return <p className="empty-state">No youth attendance for this cycle.</p>;

  return <div className="attendance-summary">
    <div className="view-switch" role="group" aria-label="Attendance report view">
      {(['Bar chart', 'Table'] as const).map(option => <Button key={option} size="sm"
        variant={view === option ? 'primary' : 'secondary'} aria-pressed={view === option}
        onClick={() => setView(option)}>{option}</Button>)}
    </div>
    {view === 'Bar chart' ? <div className="chart-scroll">
      <div className="plot" style={{ minHeight: rows.length * 36 + 100 }}>
        <canvas ref={canvas} role="img" aria-label="Sessions attended by youth and session type" />
      </div>
    </div> : <div className="table-scroll">
      <table aria-label="Attendance counts by youth">
        <thead><tr>
          <th scope="col">Youth</th>
          {sessionTypes.map(type => <th key={type} scope="col">{type}</th>)}
          <th scope="col">Total</th>
        </tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}>
          <th scope="row">{row.name}</th>
          {sessionTypes.map(type => <td key={type}>{row.counts[type]}</td>)}
          <td>{row.total}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </div>;
}
