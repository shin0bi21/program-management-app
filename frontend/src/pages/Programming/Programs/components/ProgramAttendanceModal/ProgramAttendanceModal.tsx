import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, Tooltip } from 'chart.js';
import { sessionTypeSchema } from '../../../../../../../backend/src/common/contracts/validation/programming';
import type { ProgramAttendanceYouth } from '../../../../../../../backend/src/features/programming/programs/attendance/contracts/programAttendance.schemas';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import Button from '../../../../../common/components/Button/Button';
import LoadingSpinner from '../../../../../common/components/LoadingSpinner/LoadingSpinner';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import { formatCompactPersonName } from '../../../../../common/utils/name';
import { getErrorMessage } from '../../../../../http/errors';
import { getProgramAttendance } from './api/programAttendance.api';
import './ProgramAttendanceModal.css';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Legend, Tooltip);

const sessionTypes = sessionTypeSchema.options;
const colors = {
  Regular: '#2563a6',
  'Guest Speaker': '#b77912',
  'Field Trip': '#15803d',
} satisfies Record<keyof ProgramAttendanceYouth['sessionCounts'], string>;

/** Opens the attendance report for one program cycle. */
export default function ProgramAttendanceModal({ programCycle }: { programCycle: ProgramCycleAssignment }) {
  return <Modal data={programCycle} title={`${programCycle.cycle} Attendance Report`} maxWidth="1000px" content={ProgramAttendanceContent} />;
}

/** Loads the report once it is open. */
function ProgramAttendanceContent({ data: { programId, cycleId } }: ModalContentProps<ProgramCycleAssignment, never>) {
  const query = useQuery({
    queryKey: ['programs', 'cycle-attendance', programId, cycleId],
    queryFn: ({ signal }) => getProgramAttendance({ programId, cycleId }, { signal }),
  });

  return <>
    {query.error && <MessageOverlay inline messages={[{
      message: 'Attendance report unavailable',
      details: getErrorMessage(query.error),
      action: { label: 'Retry', onClick: query.refetch },
    }]} />}
    {query.isLoading && <LoadingSpinner label="Loading attendance report…" />}
    {query.data && <AttendanceSummary youth={query.data} />}
  </>;
}

/** Displays the same ordered counts as a stacked chart and an accessible table. */
function AttendanceSummary({ youth }: { youth: ProgramAttendanceYouth[] }) {
  const [view, setView] = useState<'Bar chart' | 'Table'>('Bar chart');
  const canvas = useRef<HTMLCanvasElement>(null);
  const rows = useMemo(() => youth.map(summarizeYouth), [youth]);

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

/**
 * Adds the youth's short name and total to their counts.
 * @example Two Regular sessions and one Field Trip produce a total of three.
 */
function summarizeYouth({ youthId, firstName, lastName, sessionCounts }: ProgramAttendanceYouth) {
  return {
    id: youthId,
    name: formatCompactPersonName(firstName, lastName),
    counts: sessionCounts,
    total: sessionTypes.reduce((total, type) => total + sessionCounts[type], 0),
  };
}
