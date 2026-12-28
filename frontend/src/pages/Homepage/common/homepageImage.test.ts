// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { normalizeHomepageImage } from './homepageImage';

vi.mock('../../../http/transport', () => ({
  apiUrl: (path: string) => `https://api.example.test${path}`,
}));

describe('normalizeHomepageImage', () => {
  it('resolves backend /public/ asset paths and preserves external URLs', () => {
    const result = normalizeHomepageImage({
      id: 'image-1',
      imageUrl: '/public/image.webp',
      mobileUrl: 'https://cdn.example.test/image-mobile.webp',
      thumbnailUrl: '/public/image-thumbnail.webp',
      altText: 'Youth event',
      caption: 'Youth event.',
      displayOrder: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    expect(result.imageUrl).toBe('https://api.example.test/public/image.webp');
    expect(result.mobileUrl).toBe('https://cdn.example.test/image-mobile.webp');
    expect(result.thumbnailUrl).toBe('https://api.example.test/public/image-thumbnail.webp');
  });
});
