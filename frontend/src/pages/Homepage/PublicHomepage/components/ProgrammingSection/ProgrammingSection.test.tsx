import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { HomepageProgram } from '../../../../../../../backend/src/features/homepage/common/contracts/public.schemas';
import ProgrammingSection from './ProgrammingSection';

const programs = [
  {
    id: 'program-1',
    title: 'Future Ready',
    description: 'Build communication skills.',
    enrollmentRequired: true,
    minAge: 12,
    maxAge: 15,
    sessions: [],
  },
] satisfies HomepageProgram[];

describe('ProgrammingSection', () => {
  it('renders the grouped programs returned by the public API', () => {
    render(<ProgrammingSection programs={programs} />);

    expect(screen.getByText('Future Ready')).toBeInTheDocument();
  });

  it('shows the empty state when the API has no programs', () => {
    render(<ProgrammingSection programs={[]} />);
    expect(screen.getByText('No programs available.')).toBeInTheDocument();
  });

  it('shows one loading state while programs load', () => {
    render(<ProgrammingSection programs={[]} loading />);

    expect(screen.getByText('Loading programs…')).toBeInTheDocument();
  });

  it('shows one retry action when schedules fail', () => {
    const onRetry = vi.fn<NonNullable<ComponentProps<typeof ProgrammingSection>['onRetry']>>();
    render(<ProgrammingSection programs={[]} error="Network error" onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Programming couldn’t load.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
