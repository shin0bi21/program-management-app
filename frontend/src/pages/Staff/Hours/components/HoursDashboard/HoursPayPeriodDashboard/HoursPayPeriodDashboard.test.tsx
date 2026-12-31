import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getHoursPayPeriodData } from './api/hoursPayPeriod.api';
import type { HoursPayPeriod } from '../../../../../../../../backend/src/features/staff/hours/dashboard/contracts/hoursDashboard.schemas';
import { makeStaffReference } from '../../../../../../tests/factories/staff';
import { renderWithQueryClient } from '../../../../../../tests/queryClientTestUtils';
import HoursPayPeriodDashboard from './HoursPayPeriodDashboard';

vi.mock('./api/hoursPayPeriod.api', () => ({ getHoursPayPeriodData: vi.fn() }));

const staff = makeStaffReference();
const baseProps = { queryKey: ['hours'], staff };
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
    expect(getHoursPayPeriodData).toHaveBeenCalledWith('staff-1', { signal: expect.any(AbortSignal) });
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
    expect(getHoursPayPeriodData).toHaveBeenLastCalledWith('staff-2', { signal: expect.any(AbortSignal) });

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

    fireEvent.click(screen.getByRole('button', { name: 'See Breakdown' }));
    expect(screen.getByRole('dialog', { name: 'Zoe Wilson' })).toHaveTextContent('Aug 2 – 15');

    rerender(<HoursPayPeriodDashboard {...baseProps} staff={null} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See Breakdown' })).toBeDisabled();
  });
});
