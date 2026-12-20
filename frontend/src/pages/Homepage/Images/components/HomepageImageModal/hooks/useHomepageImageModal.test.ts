import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { HomepageImage } from '../../../../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';
import useHomepageImageModal from './useHomepageImageModal';

const image: HomepageImage = {
  id: 'image-1',
  imageUrl: '/image.webp',
  mobileUrl: '/image-mobile.webp',
  thumbnailUrl: '/image-thumbnail.webp',
  altText: 'Youth event',
  caption: 'Original caption.',
  displayOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('useHomepageImageModal', () => {
  it('initializes editing from the saved caption', async () => {
    const onSubmit = vi.fn();
    const { result } = renderHook(() => useHomepageImageModal({ image }));

    await act(() => result.current.handleSubmit(onSubmit)());

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ caption: 'Original caption.' });
  });
});
