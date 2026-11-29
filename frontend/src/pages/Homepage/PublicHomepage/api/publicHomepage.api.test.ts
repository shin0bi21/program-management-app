// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../../../http/client';
import {
  getPublicHomepageImages,
  getPublicHomepagePrograms,
  submitPublicLead,
} from './publicHomepage.api';

vi.mock('../../../../http/client', () => ({
  apiClient: { get: vi.fn(), post: vi.fn() },
}));

vi.mock('../../../../http/transport', () => ({
  apiUrl: (path: string) => `https://api.example.test${path}`,
}));

const get = vi.mocked(apiClient.get);
const post = vi.mocked(apiClient.post);

describe('publicHomepage API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads public images without authentication and resolves backend image paths', async () => {
    get.mockResolvedValue({
      images: [{
        id: 'image-1',
        imageUrl: '/public/image.webp',
        mobileUrl: 'https://cdn.example.test/image-mobile.webp',
        thumbnailUrl: '/public/image-thumbnail.webp',
        altText: 'Youth event',
        caption: 'Youth event.',
        displayOrder: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }],
    });

    const result = await getPublicHomepageImages();

    expect(get).toHaveBeenCalledWith('/public/homepage/images', { auth: false });
    expect(result.images[0]).toEqual({
      id: 'image-1',
      imageUrl: 'https://api.example.test/public/image.webp',
      mobileUrl: 'https://cdn.example.test/image-mobile.webp',
      thumbnailUrl: 'https://api.example.test/public/image-thumbnail.webp',
      altText: 'Youth event',
      caption: 'Youth event.',
      displayOrder: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('loads public programs and submits expressions of interest without authentication', () => {
    getPublicHomepagePrograms();
    const payload = {
      youthFirstName: 'Jamie',
      youthLastName: 'Test',
      dateOfBirth: `${new Date().getFullYear() - 14}-01-01`,
      school: 'Westview',
      submittedByRole: 'youth' as const,
      contactPhoneNumber: '519-555-0100',
      contactRelationship: 'guardian' as const,
      discoverySource: 'online' as const,
    };
    submitPublicLead(payload);

    expect(get).toHaveBeenCalledWith('/public/homepage/programs', { auth: false });
    expect(post).toHaveBeenCalledWith('/public/leads', payload, { auth: false });
  });
});
