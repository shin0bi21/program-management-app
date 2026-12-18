import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HoursBreakdownAction from './HoursBreakdownAction';

const summary = {
  total: 12,
  title: 'Zoe Wilson',
  subtitle: 'Aug 2 – Aug 15',
  breakdown: [{ category: 'meeting' as const, categoryLabel: 'Meeting', hours: 12 }],
};

describe('HoursBreakdownAction', () => {
  it('opens the category-colored breakdown and closes it when scope or availability changes', () => {
    const { rerender } = render(<HoursBreakdownAction data={summary} scopeKey="staff-1:2026-08-02" />);

    fireEvent.click(screen.getByRole('button', { name: 'See Breakdown' }));
    const dialog = screen.getByRole('dialog', { name: 'Zoe Wilson' });
    expect(within(dialog).getByText('Meeting').parentElement).toHaveClass('hours-category--meeting');
    expect(within(dialog).getByRole('img', { name: 'Breakdown of 12.00 hours' })).toBeInTheDocument();

    rerender(<HoursBreakdownAction data={null} scopeKey="staff-2:undefined" />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See Breakdown' })).toBeDisabled();
  });
});
