import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBioClamp } from './useBioClamp';

describe('useBioClamp', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reports overflow while clamped text is taller than its box and keeps it once expanded', () => {
    mockBioHeights({ scrollHeight: 200, clientHeight: 80 });
    render(<BioClampProbe />);

    expect(screen.getByText('overflowing, collapsed')).toBeInTheDocument();
    act(() => screen.getByRole('button').click());
    expect(screen.getByText('overflowing, expanded')).toBeInTheDocument();
  });

  it('reports no overflow when the text fits', () => {
    mockBioHeights({ scrollHeight: 80, clientHeight: 80 });
    render(<BioClampProbe />);

    expect(screen.getByText('fits, collapsed')).toBeInTheDocument();
  });
});

/** Renders the hook's state as text so cases can assert it. @example <BioClampProbe /> */
function BioClampProbe() {
  const { bioRef, expanded, overflowing, toggle } = useBioClamp();

  return (
    <>
      <p ref={bioRef}>Bio</p>
      <span>{`${overflowing ? 'overflowing' : 'fits'}, ${expanded ? 'expanded' : 'collapsed'}`}</span>
      <button onClick={toggle}>Toggle</button>
    </>
  );
}

/**
 * Stubs element heights, since jsdom does no layout.
 * @example mockBioHeights({ scrollHeight: 200, clientHeight: 80 }) // text overflows
 */
function mockBioHeights({ scrollHeight, clientHeight }: { scrollHeight: number; clientHeight: number }) {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(scrollHeight);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(clientHeight);
}
