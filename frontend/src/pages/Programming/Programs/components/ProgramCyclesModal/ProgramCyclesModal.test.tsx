import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import ProgramCyclesModal from './ProgramCyclesModal';

it('offers to retry a failed assignment load before a save is available', () => {
  const props: ComponentProps<typeof ProgramCyclesModal> = {
    program: {
      id: 'program-1',
      title: 'Skills',
      enrollmentRequired: true,
      minAge: null,
      maxAge: null,
      defaultDayOfWeek: 'tuesday',
      defaultStartTime: '17:00',
      defaultEndTime: '19:30',
      description: null,
      type: 'youth',
    },
    cycles: [{ id: 'cycle-1', title: 'Fall', startsOn: '2026-09-01', endsOn: '2026-12-01', status: 'upcoming' }],
    assignments: [],
    assignmentsReady: false,
    assignmentsError: 'Assignments unavailable',
    onRetryAssignments: vi.fn(),
    cyclesLoading: false,
    cyclesError: '',
    onRetryCycles: vi.fn(),
    onSave: vi.fn(),
    onClose: vi.fn(),
  };

  render(<ProgramCyclesModal {...props} />);

  expect(screen.getByRole('alert')).toHaveTextContent('Assignments unavailable');
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry assignments' }));
  expect(props.onRetryAssignments).toHaveBeenCalledOnce();
});
