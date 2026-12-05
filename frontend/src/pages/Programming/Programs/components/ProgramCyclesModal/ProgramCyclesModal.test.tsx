import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { expect, it, vi } from 'vitest';

import ProgramCyclesModal from './ProgramCyclesModal';

it('shows failed assignment loading without presenting unchecked cycles as saved data', () => {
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
      timezone: 'America/Toronto',
      type: 'youth',
    },
    cycles: [{ id: 'cycle-1', title: 'Fall', startsOn: '2026-09-01', endsOn: '2026-12-01', state: 'upcoming' }],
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
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
});
