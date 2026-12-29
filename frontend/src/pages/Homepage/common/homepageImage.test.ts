// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { normalizeHomepageImage } from './homepageImage';

vi.mock('../../../http/transport', () => ({
  apiUrl: (path: string) => `https://api.example.test${path}`,
}));

describe('normalizeHomepageImage', () => {
  it('points every image size at the API', () => {
    const result = normalizeHomepageImage({
      id: 'image-1',
      imageUrl: '/public/image.webp',
      mobileUrl: '/public/image-mobile.webp',
      thumbnailUrl: '/public/image-thumbnail.webp',
      altText: 'Youth event',
      caption: 'Youth event.',
      displayOrder: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    expect(result.imageUrl).toBe('https://api.example.test/public/image.webp');
    expect(result.mobileUrl).toBe('https://api.example.test/public/image-mobile.webp');
    expect(result.thumbnailUrl).toBe('https://api.example.test/public/image-thumbnail.webp');
  });
});
