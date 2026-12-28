import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HeroPhoto from './HeroPhoto';

describe('HeroPhoto', () => {
  it('falls back from the mobile source before reporting an unavailable image', () => {
    render(<HeroPhoto photo={{
      id: 'image-1',
      imageUrl: '/desktop.webp',
      mobileUrl: '/mobile.webp',
      thumbnailUrl: '/thumb.webp',
      altText: 'Youth event',
      caption: 'Youth event.',
      displayOrder: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    }} />);

    const image = screen.getByAltText('Youth event');
    const sources = document.querySelectorAll('source');
    expect(sources).toHaveLength(2);
    sources.forEach((source) => expect(source).toHaveAttribute('srcset', '/mobile.webp'));

    fireEvent.error(image);
    expect(document.querySelectorAll('source')).toHaveLength(0);
    expect(image).toHaveAttribute('src', '/desktop.webp');

    fireEvent.error(image);
    expect(screen.getByRole('status')).toHaveTextContent('Photo unavailable');
  });
});
