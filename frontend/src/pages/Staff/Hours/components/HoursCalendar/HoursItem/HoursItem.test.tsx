import { makeHoursItem } from '../../../../../../tests/factories/hours';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HoursItem from './HoursItem';

const item = makeHoursItem({
  id: 'entry-1',
  programId: 'program-1',
  program: 'Soft Skills',
  cycleId: 'cycle-1',
  cycle: 'Summer 2026',
  category: 'session' as const,
  categoryLabel: 'Session',

  sessionId: null, sessionTitle: null,
  hours: 2,
  note: 'Workshop delivery',
});

describe('HoursItem', () => {
  it('shows the saved category and duration on the calendar', () => {
    render(<HoursItem item={{ ...item, category: 'marketing', categoryLabel: 'Marketing' }} />);
    const entry = screen.getByRole('button', { name: 'Marketing, 2 hours' });
    expect(entry).toHaveTextContent('2h');
    expect(entry).toHaveTextContent('Marketing');
  });

  it('shows complete entry details on hover', async () => {
    render(<HoursItem item={item} />);

    fireEvent.mouseEnter(screen.getByRole('button', { name: /session, 2 hours/i }));

    const tooltip = await screen.findByRole('tooltip');
    expect(within(tooltip).getAllByText('Session')).toHaveLength(1);
    expect(tooltip).toHaveTextContent('Soft Skills');
    expect(tooltip).not.toHaveTextContent('Summer 2026');
    expect(tooltip).toHaveTextContent('Workshop delivery');
  });

  it('shows a placeholder instead of labeling an unspecified program as General', async () => {
    render(<HoursItem item={{ ...item, programId: null, program: null }} />);

    const timeItem = screen.getByRole('button', { name: /session, 2 hours/i });
    expect(timeItem).not.toHaveTextContent('General');
    fireEvent.mouseEnter(timeItem);

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).not.toHaveTextContent('General');
    expect(tooltip.querySelectorAll('dd')[0]).toHaveTextContent('—');
  });

  it('keeps program and category details for session time', async () => {
    render(<HoursItem item={{
      ...item,
      type: 'session',
      sessionId: 'session-1',
      sessionTitle: 'Healthy Relationships',
    }} />);
    fireEvent.mouseEnter(screen.getByRole('button'));

    const tooltip = await screen.findByRole('tooltip');
    expect(within(tooltip).getAllByText('Healthy Relationships')).toHaveLength(1);
    expect(within(tooltip).getAllByText('Session')).toHaveLength(1);
  });
});
