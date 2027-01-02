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

  it('shows loading while reference lookups load', () => {
    renderWithQueryClient(<HoursCycleDashboard
      {...baseProps}
      staff={null}
      cycles={[]}
      ready={false}
    />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading cycle hours…');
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

    expect(screen.getByText('Cycle').nextSibling).toHaveTextContent('None');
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

  it('browses earlier cycles and back to the current one', async () => {
    const earlier = makeCycle({ id: 'cycle-0', title: 'Spring 2026', status: 'completed' });
    const upcoming = makeCycle({ id: 'cycle-2', title: 'Fall 2026', status: 'upcoming' });
    vi.mocked(getHoursCycleSummaryData)
      .mockResolvedValueOnce(cycleSummary)
      .mockResolvedValueOnce({ ...cycleSummary, averageHours: 4 });
    renderWithQueryClient(<HoursCycleDashboard {...baseProps} cycles={[upcoming, cycle, earlier]} />);
    await screen.findByText('9.00');
    expect(screen.getByRole('button', { name: 'Next cycle' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Previous cycle' }));

    expect(await screen.findByText('4.00')).toBeInTheDocument();
    expect(screen.getByText('Cycle').nextSibling).toHaveTextContent('Spring 2026');
    expect(getHoursCycleSummaryData).toHaveBeenLastCalledWith('staff-1', 'cycle-0', { signal: expect.any(AbortSignal) });
    expect(screen.getByRole('button', { name: 'Previous cycle' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Next cycle' }));

    // The saved cycle shows at once, without the spinner.
    expect(screen.getByText('9.00')).toBeInTheDocument();
    expect(screen.getByText('Cycle').nextSibling).toHaveTextContent('Summer 2026');
    expect(screen.getByRole('button', { name: 'Next cycle' })).toBeDisabled();
  });

  it('opens the breakdown and closes it when staff selection is cleared', async () => {
    const { rerender } = renderWithQueryClient(<HoursCycleDashboard {...baseProps} />);
    await screen.findByText('9.00');

    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    expect(screen.getByRole('dialog', { name: 'Zoe Wilson' })).toHaveTextContent('Biweekly Average');

    rerender(<HoursCycleDashboard {...baseProps} staff={null} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View' })).toBeDisabled();
  });
});
