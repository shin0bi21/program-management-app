import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NavArrows from './NavArrows';

describe('NavArrows', () => {
  it('moves each way and turns off the arrow with nowhere to go', () => {
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    const { rerender } = render(<NavArrows label="page" onPrevious={onPrevious} onNext={onNext} />);

    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPrevious).toHaveBeenCalledOnce();
    expect(onNext).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onNext).toHaveBeenCalledOnce();

    rerender(<NavArrows label="page" onPrevious={onPrevious} />);
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });
});
