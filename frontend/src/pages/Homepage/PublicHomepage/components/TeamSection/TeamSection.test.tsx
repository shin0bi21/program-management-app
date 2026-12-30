import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TeamSection from './TeamSection';

describe('TeamSection', () => {
  it('shows one retry action when the team fails to load', () => {
    const onRetry = vi.fn<NonNullable<ComponentProps<typeof TeamSection>['onRetry']>>();
    render(<TeamSection members={[]} error="Network error" onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Our team couldn’t load.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('stays hidden when there are no staff to show', () => {
    const { container } = render(<TeamSection members={[]} />);

    expect(container).toBeEmptyDOMElement();
  });
});
