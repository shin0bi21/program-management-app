import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AttendanceGroup, SessionAttendance } from '../../../../../../../backend/src/common/contracts/attendance.schemas';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import ViewAttendanceModal from './ViewAttendanceModal';

const chart = vi.hoisted(() => vi.fn(class {
  static register() {}
  destroy() {}
}));
vi.mock('chart.js', async importOriginal => ({ ...await importOriginal<typeof import('chart.js')>(), Chart: chart }));

const attendance: AttendanceGroup = {
  programCycle: { programId: 'program-1', cycleId: 'cycle-1', program: 'Soft Skills', cycle: 'Summer 2026', enrollmentRequired: true },
  averageAttendance: null,
  youth: [],
};

const session: SessionAttendance = {
  id: 'session-1', sessionType: 'Regular', title: 'Teamwork', date: '2026-07-21', startTime: '17:00',
  completed: true, cancelledAt: null, status: 'present', notes: null, sessionNotes: [],
};

describe('ViewAttendanceModal', () => {
  it('shows an empty state for a cycle without youth', () => {
    renderOpenModal(ViewAttendanceModal, { attendance });

    expect(screen.getByRole('dialog', { name: 'Summer 2026 Attendance Report' })).toBeInTheDocument();
    expect(screen.getByText('No youth attendance for this cycle.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows attended session counts in matching chart and table order', () => {
    const youth = {
      id: 'youth-1', firstName: 'Alex', lastName: 'Lee', presentCount: 1, lateCount: 1, absentCount: 2,
      sessions: [
        session,
        { ...session, sessionType: 'Field Trip', status: 'late' },
        { ...session, status: 'absent' },
        { ...session, status: 'excused' },
        { ...session, status: null },
        { ...session, completed: false },
        { ...session, cancelledAt: '2026-07-20T12:00:00Z' },
      ],
    } satisfies AttendanceGroup['youth'][number];
    const otherYouth = { ...youth, id: 'youth-2', firstName: 'Sam', sessions: [], presentCount: 0, lateCount: 0, absentCount: 0 };
    renderOpenModal(ViewAttendanceModal, { attendance: { ...attendance, youth: [youth, otherYouth] } });

    expect(screen.getByRole('button', { name: 'Bar chart', pressed: true })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getByRole('button', { name: 'Table', pressed: true })).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'Attendance counts by youth' });
    expect(within(table).getAllByRole('rowheader').map(cell => cell.textContent)).toEqual(['Alex L.', 'Sam L.']);
    expect(within(table).getAllByRole('columnheader').map(cell => cell.textContent))
      .toEqual(['Youth', 'Regular', 'Guest Speaker', 'Field Trip', 'Total']);
    expect(within(table).getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell').map(cell => cell.textContent)))
      .toEqual([['1', '0', '1', '2'], ['0', '0', '0', '0']]);
    fireEvent.click(screen.getByRole('button', { name: 'Bar chart' }));
    expect(chart).toHaveBeenCalledWith(screen.getByRole('img'), expect.objectContaining({
      type: 'bar',
      options: expect.objectContaining({ indexAxis: 'y' }),
      data: {
        labels: ['Alex L.', 'Sam L.'],
        datasets: [
          expect.objectContaining({ label: 'Regular', data: [1, 0] }),
          expect.objectContaining({ label: 'Guest Speaker', data: [0, 0] }),
          expect.objectContaining({ label: 'Field Trip', data: [1, 0] }),
        ],
      },
    }));
  });
});
