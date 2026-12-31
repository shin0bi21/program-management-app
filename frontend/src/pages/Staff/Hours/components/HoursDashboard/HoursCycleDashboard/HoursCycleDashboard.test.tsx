import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getHoursCycleSummaryData } from './api/hoursCycleSummary.api';
import { makeCycle } from '../../../../../../tests/factories/cycle';
import { makeStaffReference } from '../../../../../../tests/factories/staff';
import { renderWithQueryClient } from '../../../../../../tests/queryClientTestUtils';
import HoursCycleDashboard from './HoursCycleDashboard';

vi.mock('./api/hoursCycleSummary.api', () => ({ getHoursCycleSummaryData: vi.fn() }));

const staff = makeStaffReference();
const cycle = makeCycle();
const baseProps = { queryKey: ['hours'], staff, cycles: [cycle] };
const cycleSummary = { periodCount: 2, averageHours: 9, breakdown: [{ category: 'meeting' as const, categoryLabel: 'Meeting', hours: 9 }] };

describe('HoursCycleDashboard', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getHoursCycleSummaryData).mockResolvedValue(cycleSummary);
  });

  it('asks for a staff member before loading the current cycle', async () => {
    const { rerender } = renderWithQueryClient(<HoursCycleDashboard
      {...baseProps}
      staff={null}
    />);
    expect(screen.getByText('Select a staff member to view their cycle hours.')).toBeInTheDocument();
    expect(getHoursCycleSummaryData).not.toHaveBeenCalled();

    rerender(<HoursCycleDashboard {...baseProps} />);

    await screen.findByText('9.00');
    expect(getHoursCycleSummaryData).toHaveBeenCalledWith('staff-1', 'cycle-1', { signal: expect.any(AbortSignal) });
  });

  it('shows loading instead of the empty-cycle message while reference lookups load', () => {
    renderWithQueryClient(<HoursCycleDashboard
      {...baseProps}
      staff={null}
      cycles={[]}
      ready={false}
    />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading cycle hours…');
    expect(screen.queryByText('No current cycle is available.')).not.toBeInTheDocument();
    expect(screen.queryByText('Select a staff member to view their cycle hours.')).not.toBeInTheDocument();
    expect(getHoursCycleSummaryData).not.toHaveBeenCalled();
  });

  it('keeps failed cycle requests distinct from empty results and retries', async () => {
    vi.mocked(getHoursCycleSummaryData).mockRejectedValue(new Error('Cycle offline'));
    renderWithQueryClient(<HoursCycleDashboard {...baseProps} />);
    await screen.findByText('Cycle hours unavailable');
    vi.mocked(getHoursCycleSummaryData).mockResolvedValue(cycleSummary);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('9.00')).toBeInTheDocument();
  });

  it('does not substitute a historical or upcoming cycle when none is active', () => {
    renderWithQueryClient(<HoursCycleDashboard
      {...baseProps}
      cycles={[{ ...cycle, status: 'completed' }, { ...cycle, id: 'next-cycle', status: 'upcoming' }]}
    />);

    expect(screen.getByText('No current cycle is available.')).toBeInTheDocument();
    expect(getHoursCycleSummaryData).not.toHaveBeenCalled();
  });

  it('loads the biweekly average for the new current cycle', async () => {
    const { rerender } = renderWithQueryClient(<HoursCycleDashboard {...baseProps} />);
    await screen.findByText('9.00');
    vi.mocked(getHoursCycleSummaryData).mockResolvedValue({ ...cycleSummary, averageHours: 6 });

    rerender(<HoursCycleDashboard
      {...baseProps}
      cycles={[{ ...cycle, status: 'completed' }, { ...cycle, id: 'cycle-2', title: 'Fall 2026' }]}
    />);

    expect(await screen.findByText('6.00')).toBeInTheDocument();
    expect(getHoursCycleSummaryData).toHaveBeenLastCalledWith('staff-1', 'cycle-2', { signal: expect.any(AbortSignal) });
  });

  it('opens the breakdown and closes it when staff selection is cleared', async () => {
    const { rerender } = renderWithQueryClient(<HoursCycleDashboard {...baseProps} />);
    await screen.findByText('9.00');

    fireEvent.click(screen.getByRole('button', { name: 'See Breakdown' }));
    expect(screen.getByRole('dialog', { name: 'Zoe Wilson' })).toHaveTextContent('Biweekly Average');

    rerender(<HoursCycleDashboard {...baseProps} staff={null} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See Breakdown' })).toBeDisabled();
  });
});
