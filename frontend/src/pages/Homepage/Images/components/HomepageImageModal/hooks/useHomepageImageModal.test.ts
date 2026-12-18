import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import type { HomepageImage } from '../../../../../../../../backend/src/features/homepage/contracts/homepage.schemas';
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
  it('hands the edited caption to the owner save with the saved image id', async () => {
    const onSave = vi.fn<Parameters<typeof useHomepageImageModal>[0]['onSave']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useHomepageImageModal({ image, onSave }), {
      wrapper: createQueryClientWrapper(createTestQueryClient()),
    });

    await act(() => result.current.submit());

    await waitFor(() => expect(onSave).toHaveBeenCalledExactlyOnceWith({ caption: 'Original caption.' }, image.id));
    expect(result.current.action).toBe('update');
  });
});
