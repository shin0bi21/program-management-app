import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import StaffSection from './StaffSection';

describe('StaffSection', () => {
  it('shows one retry action when staff fail to load', () => {
    const onRetry = vi.fn<NonNullable<ComponentProps<typeof StaffSection>['onRetry']>>();
    render(<StaffSection members={[]} error="Network error" onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Our team couldn’t load.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('stays hidden when there are no staff to show', () => {
    const { container } = render(<StaffSection members={[]} />);

    expect(container).toBeEmptyDOMElement();
  });
});
