import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SessionYouthChecklist from './SessionYouthChecklist';

const roster = [
  { youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson', status: null, notes: null },
];

describe('SessionYouthChecklist', () => {
  it('renders loading, error, and enrollment-dependent empty states', () => {
    const props = {
      roster: [],
      selectedYouthIds: [],
      disabled: false,
      onToggle: vi.fn(),
    } as const;
    const view = render(
      <SessionYouthChecklist {...props} enrollmentRequired={true} loading error={undefined} />,
    );
    expect(screen.getByText('Loading youth…')).toBeInTheDocument();

    view.rerender(
      <SessionYouthChecklist {...props} enrollmentRequired={true} loading={false} error="Roster failed" />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Roster failed');

    view.rerender(
      <SessionYouthChecklist {...props} enrollmentRequired={false} loading={false} error={undefined} />,
    );
    expect(screen.getByText('No youth have checked into this session yet.')).toBeInTheDocument();

    view.rerender(
      <SessionYouthChecklist {...props} enrollmentRequired={true} loading={false} error={undefined} />,
    );
    expect(screen.getByText('No youth are enrolled in this cycle.')).toBeInTheDocument();
  });

  it('renders checked state, forwards toggles, and disables the completed form', () => {
    const onToggle = vi.fn<ComponentProps<typeof SessionYouthChecklist>['onToggle']>();
    const view = render(
      <SessionYouthChecklist
        enrollmentRequired={true}
        roster={roster}
        selectedYouthIds={['youth-1']}
        loading={false}
        disabled
        onToggle={onToggle}
      />,
    );

    const checkbox = screen.getByRole('checkbox', { name: 'Maya Thompson' });
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();

    view.rerender(
      <SessionYouthChecklist
        enrollmentRequired={true}
        roster={roster}
        selectedYouthIds={['youth-1']}
        loading={false}
        disabled={false}
        onToggle={onToggle}
      />,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Maya Thompson' }));
    expect(onToggle).toHaveBeenCalledWith('youth-1');
  });
});
