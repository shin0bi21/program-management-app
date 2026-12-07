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
    render(<SessionAttendanceRoster
      roster={[]}
      selections={{}}
      disabled={false}
      onStatusChange={vi.fn()}
    />);

    expect(screen.getByText('No youth were enrolled for this session.')).toBeInTheDocument();
  });

  it('forwards enrolled status changes and disables the control while saving', () => {
    const onStatusChange = vi.fn<ComponentProps<typeof SessionAttendanceRoster>['onStatusChange']>();
    const view = render(<SessionAttendanceRoster
      roster={roster}
      selections={{ 'youth-1': 'present' }}
      disabled={false}
      onStatusChange={onStatusChange}
    />);

    fireEvent.click(screen.getByRole('button', { name: 'Attendance for Maya Thompson' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Late' }));
    expect(onStatusChange).toHaveBeenCalledWith('youth-1', 'late');

    view.rerender(<SessionAttendanceRoster
      roster={roster}
      selections={{ 'youth-1': 'late' }}
      disabled
      onStatusChange={onStatusChange}
    />);
    expect(screen.getByRole('button', { name: 'Attendance for Maya Thompson' })).toBeDisabled();
  });
});
