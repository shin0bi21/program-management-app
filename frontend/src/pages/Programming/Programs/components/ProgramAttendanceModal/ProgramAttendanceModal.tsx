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
import '../../../../../common/components/Table/Table.css';
import './ProgramAttendanceModal.css';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Legend, Tooltip);

const sessionTypes = sessionTypeSchema.options;
const colors = {
  Regular: '#3b5ccc',
  'Guest Speaker': '#ffb52e',
  'Field Trip': '#2fb391',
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

/** Displays the same ordered counts as an accessible table and a stacked chart. */
function AttendanceSummary({ youth }: { youth: ProgramAttendanceYouth[] }) {
  const [view, setView] = useState<'Table' | 'Bar chart'>('Table');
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
          // In a stacked bar, only the outer end is rounded.
          borderRadius: 6,
        })),
      },
      options: {
        indexAxis: 'y',
        maintainAspectRatio: false,
        color: '#6b7280',
        font: { family: getComputedStyle(canvas.current).fontFamily, size: 13 },
        interaction: { mode: 'index', axis: 'y', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'start',
            labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 20 },
          },
          tooltip: { backgroundColor: '#12161f', padding: 12, cornerRadius: 8, boxPadding: 6, usePointStyle: true },
        },
        scales: {
          y: {
            stacked: true,
            border: { display: false },
            grid: { display: false },
            ticks: { autoSkip: false, color: '#12161f', padding: 8 },
          },
          x: {
            stacked: true,
            beginAtZero: true,
            border: { display: false },
            grid: { color: '#f0f1f4' },
            ticks: { precision: 0, color: '#6b7280' },
            title: { display: true, text: 'Sessions attended', color: '#6b7280' },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [rows, view]);

  if (!rows.length) return <p className="empty-state">No youth attendance for this cycle.</p>;

  return <div className="attendance-summary">
    <div className="view-switch" role="group" aria-label="Attendance report view">
      {(['Table', 'Bar chart'] as const).map(option => <Button key={option} size="sm"
        variant={view === option ? 'primary' : 'secondary'} aria-pressed={view === option}
        onClick={() => setView(option)}>{option}</Button>)}
    </div>
    {view === 'Table' ? <div className="table-scroll">
      <table className="table" aria-label="Attendance counts by youth">
        <thead><tr>
          <th scope="col">Youth</th>
          {sessionTypes.map(type => <th key={type} scope="col">{type}</th>)}
          <th scope="col">Total</th>
        </tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}>
          <th scope="row">{row.name}</th>
          {sessionTypes.map(type => <td key={type} data-column-id={type}>{row.counts[type]}</td>)}
          <td>{row.total}</td>
        </tr>)}</tbody>
      </table>
    </div> : <div className="chart-scroll">
      <div className="plot" style={{ minHeight: rows.length * 36 + 100 }}>
        <canvas ref={canvas} role="img" aria-label="Sessions attended by youth and session type" />
      </div>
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
