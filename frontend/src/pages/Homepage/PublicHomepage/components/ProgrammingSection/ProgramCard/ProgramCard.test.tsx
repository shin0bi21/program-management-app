import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomepageProgram } from '../../../../../../../../backend/src/features/homepage/common/contracts/public.schemas';
import ProgramCard from './ProgramCard';

const program: HomepageProgram = {
  id: 'program-1', title: 'Future Ready', description: 'Build confidence and communication skills.',
  enrollmentRequired: true, minAge: 12, maxAge: 15,
  sessions: [
    { id: 'session-1', title: 'Communication', date: '2026-11-10' },
    { id: 'session-2', title: 'Cooking', date: '2026-11-11' },
    { id: 'session-3', title: 'Careers', date: '2026-11-12' },
  ],
};

describe('ProgramCard', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 10, 21));
  });

  afterEach(() => vi.useRealTimers());

  it('renders saved dates and counts days from local today', () => {
    render(<ProgramCard program={program} />);

    const rows = within(screen.getByRole('list', { name: 'Upcoming sessions' })).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('10NovCommunicationToday');
    expect(rows[1]).toHaveTextContent('11NovCookingTomorrow');
    expect(rows[2]).toHaveTextContent('12NovCareersIn 2 days');
    expect(rows[0].querySelector('time')).toHaveAttribute('datetime', '2026-11-10');
    expect(screen.getByText('Ages 12–15')).toBeInTheDocument();
  });

  it('renders saved session titles for open-attendance programs', () => {
    render(<ProgramCard program={{ ...program, enrollmentRequired: false, minAge: null, maxAge: null,
      sessions: program.sessions.slice(0, 1) }} />);

    expect(screen.getByText('All Ages')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Upcoming sessions' })).getByText('Communication')).toBeInTheDocument();
  });

  it.each([
    ['Future Ready', 'sun'],
    ['  job readiness ', 'path'],
    ['Drop In', 'conversation'],
  ])('shows the brochure illustration for %s', (title, kind) => {
    const { container } = render(<ProgramCard program={{ ...program, title }} />);

    expect(container.querySelector(`.program-illustration.${kind}`)).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows no illustration for a program without brochure artwork', () => {
    const { container } = render(<ProgramCard program={{ ...program, title: 'Art Club' }} />);

    expect(container.querySelector('.program-illustration')).toBeNull();
  });

  it('uses the standard empty state for open-attendance programs', () => {
    render(<ProgramCard program={{ ...program, enrollmentRequired: false, sessions: [] }} />);

    expect(screen.getByText('No upcoming sessions scheduled.')).toBeInTheDocument();
  });
});
