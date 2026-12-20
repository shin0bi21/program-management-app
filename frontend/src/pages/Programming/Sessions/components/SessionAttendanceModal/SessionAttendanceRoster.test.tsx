import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SessionAttendanceRoster from './SessionAttendanceRoster';

const roster = [{
  youthId: 'youth-1',
  firstName: 'Maya',
  lastName: 'Thompson',
  status: 'present' as const,
  notes: null,
}];

describe('SessionAttendanceRoster', () => {
  it('renders the roster-specific empty state', () => {
    render(
      <SessionAttendanceRoster
        roster={[]}
        statuses={{}}
        onStatusChange={vi.fn()}
      />,
    );

    expect(screen.getByText('No youth were enrolled for this session.')).toBeInTheDocument();
  });

  it('emits the youth ID and new status when enrolled attendance changes', () => {
    const onStatusChange = vi.fn<ComponentProps<typeof SessionAttendanceRoster>['onStatusChange']>();
    render(
      <SessionAttendanceRoster
        roster={roster}
        statuses={{ 'youth-1': 'present' }}
        onStatusChange={onStatusChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Attendance for Maya Thompson' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Late' }));

    expect(onStatusChange).toHaveBeenCalledWith('youth-1', 'late');
  });
});
