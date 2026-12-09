import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ResourceCard from './ResourceCard';

describe('ResourceCard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('combines education and school in the staff details', () => {
    render(<ResourceCard
      name="Jamie Test"
      role="Facilitator"
      bio="Supports local youth."
      education="Social Work"
      school="University of Windsor"
      imageSrc="/jamie.webp"
      imageMobileSrc="/jamie-mobile.webp"
      imageAlt="Jamie at a youth event"
    />);

    expect(screen.getByText('Social Work, University of Windsor')).toBeInTheDocument();
  });

  it('uses an initial placeholder when no image is supplied', () => {
    const { container } = render(<ResourceCard
      name="Jamie Test"
      role="Facilitator"
      bio="Supports local youth."
    />);

    expect(container.querySelector('.resource-photo-placeholder')).toHaveTextContent('J');
  });

  it('offers a Read more toggle for a clipped bio', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(80);
    render(<ResourceCard name="Jamie Test" role="Facilitator" bio="Supports local youth." />);

    const toggle = screen.getByRole('button', { name: 'Read more' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', screen.getByText('Supports local youth.').id);
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('hides the toggle when the bio fits', () => {
    render(<ResourceCard name="Jamie Test" role="Facilitator" bio="Supports local youth." />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
