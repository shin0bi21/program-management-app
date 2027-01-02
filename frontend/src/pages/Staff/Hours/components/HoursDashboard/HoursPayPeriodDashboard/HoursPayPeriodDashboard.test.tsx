import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getHoursPayPeriodData } from './api/hoursPayPeriod.api';
import type { HoursPayPeriod } from '../../../../../../../../backend/src/features/staff/hours/dashboard/contracts/hoursDashboard.schemas';
import { makeCycle } from '../../../../../../tests/factories/cycle';
import { makeStaffReference } from '../../../../../../tests/factories/staff';
import { renderWithQueryClient } from '../../../../../../tests/queryClientTestUtils';
import HoursPayPeriodDashboard from './HoursPayPeriodDashboard';

vi.mock('./api/hoursPayPeriod.api', () => ({ getHoursPayPeriodData: vi.fn() }));

const staff = makeStaffReference();
const baseProps = { queryKey: ['hours'], staff, cycles: [makeCycle()] };
const payPeriod = {
  periodStart: '2026-08-02', periodEnd: '2026-08-15', totalHours: 12,
  breakdown: [{ category: 'meeting' as const, categoryLabel: 'Meeting', hours: 12 }],
};

describe('HoursPayPeriodDashboard', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getHoursPayPeriodData).mockResolvedValue(payPeriod);
  });

  it('asks for a staff member before loading the current pay period', async () => {
    const { rerender } = renderWithQueryClient(<HoursPayPeriodDashboard
      {...baseProps}
      staff={null}
    />);
    expect(screen.getByText('Select a staff member to view their pay-period hours.')).toBeInTheDocument();
    expect(getHoursPayPeriodData).not.toHaveBeenCalled();

    rerender(<HoursPayPeriodDashboard {...baseProps} />);

    expect(await screen.findByText('12.00')).toBeInTheDocument();
    expect(screen.getByText('Aug 2 – 15')).toBeInTheDocument();
    expect(getHoursPayPeriodData).toHaveBeenCalledWith({ staffId: 'staff-1', date: undefined }, { signal: expect.any(AbortSignal) });
  });

  it('loads the previous period and opens its matching breakdown', async () => {
    let resolvePrevious!: (data: HoursPayPeriod) => void;
    vi.mocked(getHoursPayPeriodData)
      .mockResolvedValueOnce(payPeriod)
      .mockReturnValueOnce(new Promise(resolve => { resolvePrevious = resolve; }));
    renderWithQueryClient(<HoursPayPeriodDashboard {...baseProps} />);
    await screen.findByText('Aug 2 – 15');

    fireEvent.click(screen.getByRole('button', { name: 'Previous pay period' }));

    expect(getHoursPayPeriodData).toHaveBeenLastCalledWith(
      { staffId: 'staff-1', date: '2026-08-01' }, { signal: expect.any(AbortSignal) },
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading pay-period hours');
    expect(screen.queryByText('12.00')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous pay period' })).toBeDisabled();

    resolvePrevious({
      periodStart: '2026-07-19', periodEnd: '2026-08-01', totalHours: 3,
      breakdown: [{ category: 'outreach', categoryLabel: 'Outreach', hours: 3 }],
    });
    expect(await screen.findByText('Jul 19 – Aug 1')).toBeInTheDocument();
    expect(screen.getByText('3.00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Jul 19 – Aug 1');
    expect(dialog).toHaveTextContent('Outreach');
    expect(dialog).toHaveTextContent('3.00');
  });

  it('goes forward only as far as the current period', async () => {
    vi.mocked(getHoursPayPeriodData).mockResolvedValueOnce(payPeriod).mockResolvedValueOnce({
      periodStart: '2026-07-19', periodEnd: '2026-08-01', totalHours: 0, breakdown: [],
    });
    renderWithQueryClient(<HoursPayPeriodDashboard {...baseProps} />);
    await screen.findByText('Aug 2 – 15');
    expect(screen.getByRole('button', { name: 'Next pay period' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Previous pay period' }));
    await screen.findByText('Jul 19 – Aug 1');
    fireEvent.click(screen.getByRole('button', { name: 'Next pay period' }));

    // The saved period shows at once, without the spinner.
    expect(screen.getByText('Aug 2 – 15')).toBeInTheDocument();
    expect(getHoursPayPeriodData).toHaveBeenLastCalledWith(
      { staffId: 'staff-1', date: undefined }, { signal: expect.any(AbortSignal) },
    );
    expect(screen.getByRole('button', { name: 'Next pay period' })).toBeDisabled();
  });

  it('stops going back when no cycle starts before the period shown', async () => {
    renderWithQueryClient(<HoursPayPeriodDashboard {...baseProps} cycles={[makeCycle({ startsOn: payPeriod.periodStart })]} />);
    await screen.findByText('Aug 2 – 15');

    expect(screen.getByRole('button', { name: 'Previous pay period' })).toBeDisabled();
  });

  it('replaces stale totals while loading a newly selected staff member', async () => {
    let resolveNext!: (data: HoursPayPeriod) => void;
    vi.mocked(getHoursPayPeriodData)
      .mockResolvedValueOnce(payPeriod)
      .mockReturnValueOnce(new Promise(resolve => { resolveNext = resolve; }));
    const { rerender } = renderWithQueryClient(<HoursPayPeriodDashboard {...baseProps} />);
    await screen.findByText('12.00');

    rerender(<HoursPayPeriodDashboard
      {...baseProps}
      staff={{ ...staff, id: 'staff-2', firstName: 'Jordan', lastName: 'Lee' }}
    />);

    expect(screen.queryByText('12.00')).not.toBeInTheDocument();
    expect(getHoursPayPeriodData).toHaveBeenLastCalledWith({ staffId: 'staff-2', date: undefined }, { signal: expect.any(AbortSignal) });

    resolveNext({ ...payPeriod, totalHours: 6 });
    expect(await screen.findByText('6.00')).toBeInTheDocument();
  });

  it('recovers when pay-period hours fail to load', async () => {
    vi.mocked(getHoursPayPeriodData).mockRejectedValueOnce(new Error('Offline'));
    renderWithQueryClient(<HoursPayPeriodDashboard {...baseProps} />);
    expect(await screen.findByText('Pay-period hours unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('12.00')).toBeInTheDocument();
  });

  it('opens the breakdown and closes it when staff selection is cleared', async () => {
    const { rerender } = renderWithQueryClient(<HoursPayPeriodDashboard {...baseProps} />);
    await screen.findByText('12.00');

    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    expect(screen.getByRole('dialog', { name: 'Zoe Wilson' })).toHaveTextContent('Aug 2 – 15');

    rerender(<HoursPayPeriodDashboard {...baseProps} staff={null} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View' })).toBeDisabled();
  });
});
