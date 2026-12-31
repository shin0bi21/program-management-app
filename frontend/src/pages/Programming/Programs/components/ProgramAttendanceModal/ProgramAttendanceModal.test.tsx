import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { ProgramAttendanceYouth } from '../../../../../../../backend/src/features/programming/programs/attendance/contracts/programAttendance.schemas';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { getProgramAttendance } from './api/programAttendance.api';
import ProgramAttendanceModal from './ProgramAttendanceModal';

const chart = vi.hoisted(() => vi.fn(class {
  static register() {}
  destroy() {}
}));
vi.mock('chart.js', async importOriginal => ({ ...await importOriginal<typeof import('chart.js')>(), Chart: chart }));
vi.mock('./api/programAttendance.api', () => ({ getProgramAttendance: vi.fn() }));

const programCycle: ProgramCycleAssignment = {
  programId: 'program-1', program: 'Art',
  enrollmentRequired: true, minAge: null, maxAge: null,
  cycleId: 'cycle-1', cycle: 'Fall', startsOn: '2026-09-01', endsOn: '2026-12-01', status: 'active',
  enrolledCount: 12,
  uniqueAttendeeCount: 10,
};

describe('ProgramAttendanceModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramAttendance).mockResolvedValue([]);
  });

  it('loads the report for the opened cycle', async () => {
    renderOpenModal(ProgramAttendanceModal, { programCycle });

    expect(screen.getByRole('dialog', { name: 'Fall Attendance Report' })).toBeInTheDocument();
    expect(screen.getByText('Loading attendance report…')).toBeInTheDocument();
    expect(await screen.findByText('No youth attendance for this cycle.')).toBeInTheDocument();
    expect(getProgramAttendance).toHaveBeenCalledExactlyOnceWith(
      { programId: 'program-1', cycleId: 'cycle-1' },
      { signal: expect.any(AbortSignal) },
    );
  });

  it('recovers when the report fails to load', async () => {
    vi.mocked(getProgramAttendance).mockRejectedValueOnce(new Error('Offline'));
    renderOpenModal(ProgramAttendanceModal, { programCycle });
    expect(await screen.findByText('Attendance report unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('No youth attendance for this cycle.')).toBeInTheDocument();
  });

  it('shows attended session counts in matching chart and table order', async () => {
    const youth: ProgramAttendanceYouth[] = [
      { youthId: 'youth-1', firstName: 'Alex', lastName: 'Lee', sessionCounts: { Regular: 1, 'Guest Speaker': 0, 'Field Trip': 1 } },
      { youthId: 'youth-2', firstName: 'Sam', lastName: 'Lee', sessionCounts: { Regular: 0, 'Guest Speaker': 0, 'Field Trip': 0 } },
    ];
    vi.mocked(getProgramAttendance).mockResolvedValue(youth);
    renderOpenModal(ProgramAttendanceModal, { programCycle });

    expect(await screen.findByRole('button', { name: 'Bar chart', pressed: true })).toBeInTheDocument();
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

    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Attendance counts by youth' });
    expect(within(table).getAllByRole('rowheader').map(cell => cell.textContent)).toEqual(['Alex L.', 'Sam L.']);
    expect(within(table).getAllByRole('columnheader').map(cell => cell.textContent))
      .toEqual(['Youth', 'Regular', 'Guest Speaker', 'Field Trip', 'Total']);
    expect(within(table).getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell').map(cell => cell.textContent)))
      .toEqual([['1', '0', '1', '2'], ['0', '0', '0', '0']]);
  });
});
