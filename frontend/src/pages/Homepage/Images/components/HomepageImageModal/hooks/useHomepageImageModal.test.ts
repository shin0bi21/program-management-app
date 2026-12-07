import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createHomepageImage, updateHomepageImage } from '../../../api/manageHomepage.api';
import type { HomepageImage } from '../../../../common/homepageImage';
import useHomepageImageModal from './useHomepageImageModal';

vi.mock('../../../api/manageHomepage.api', () => ({
  createHomepageImage: vi.fn(),
  updateHomepageImage: vi.fn(),
}));

const image: HomepageImage = {
  id: 'image-1',
  imageUrl: '/image.webp',
  mobileUrl: '/image-mobile.webp',
  thumbnailUrl: '/image-thumbnail.webp',
  altText: 'Youth event',
  caption: 'Original caption.',
  displayOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('useHomepageImageModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updates an image before reconciling the page owner', async () => {
    const savedImage = { ...image, caption: 'Server caption.', updatedAt: '2026-02-01T00:00:00.000Z' };
    vi.mocked(updateHomepageImage).mockResolvedValue(savedImage);
    const onSaved = vi.fn<Parameters<typeof useHomepageImageModal>[0]['onSaved']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useHomepageImageModal({ image, onSaved }));

    act(() => result.current.setValue('caption', 'Updated caption.'));
    await act(() => result.current.submit());

    expect(updateHomepageImage).toHaveBeenCalledWith(image.id, { caption: 'Updated caption.' });
    expect(onSaved).toHaveBeenCalledOnce();
    expect(onSaved).toHaveBeenCalledWith(savedImage);
    expect(vi.mocked(updateHomepageImage).mock.invocationCallOrder[0]).toBeLessThan(onSaved.mock.invocationCallOrder[0]);
  });

  it('uploads the selected file and reconciles the saved image', async () => {
    const file = new File(['image'], 'homepage.webp', { type: 'image/webp' });
    const savedImage = { ...image, id: 'image-2', caption: 'Server caption.', displayOrder: 1 };
    vi.mocked(createHomepageImage).mockResolvedValue(savedImage);
    const onSaved = vi.fn<Parameters<typeof useHomepageImageModal>[0]['onSaved']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useHomepageImageModal({ image: null, onSaved }));

    act(() => result.current.setValue('image', Object.assign([file], { item: (index: number) => index === 0 ? file : null })));
    act(() => result.current.setValue('caption', 'New image.'));
    await act(() => result.current.submit());

    expect(createHomepageImage).toHaveBeenCalledWith({ image: file, caption: 'New image.' });
    expect(onSaved).toHaveBeenCalledOnce();
    expect(onSaved).toHaveBeenCalledWith(savedImage);
  });

  it('keeps the modal open with an actionable error when no file is selected', async () => {
    const onSaved = vi.fn<Parameters<typeof useHomepageImageModal>[0]['onSaved']>();
    const { result } = renderHook(() => useHomepageImageModal({ image: null, onSaved }));

    act(() => result.current.setValue('caption', 'New image.'));
    await act(() => result.current.submit());

    expect(createHomepageImage).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({
      submitStatus: 'error',
      statusMessages: { error: 'Choose an image to upload' },
    });
  });

  it('surfaces mutation errors and permits retry', async () => {
    vi.mocked(updateHomepageImage)
      .mockRejectedValueOnce(new Error('Image update failed'))
      .mockResolvedValueOnce(image);
    const onSaved = vi.fn<Parameters<typeof useHomepageImageModal>[0]['onSaved']>().mockResolvedValue(undefined);
    const { result } = renderHook(() => useHomepageImageModal({ image, onSaved }));

    act(() => result.current.setValue('caption', 'Updated caption.'));
    await act(() => result.current.submit());
    expect(result.current).toMatchObject({ submitStatus: 'error', statusMessages: { error: 'Image update failed' } });

    await act(() => result.current.submit());
    expect(updateHomepageImage).toHaveBeenCalledTimes(2);
    expect(onSaved).toHaveBeenCalledOnce();
    expect(result.current.submitStatus).toBe('success');
  });
});
