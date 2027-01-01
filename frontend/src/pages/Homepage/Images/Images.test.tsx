import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import Images from './Images';
import {
  createHomepageImage,
  deleteHomepageImage,
  getManagedHomepage,
  reorderHomepageImages,
  setHomepageImage,
} from './api/manageHomepage.api';
import type { HomepageImage } from '../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';
import type HomepageImageList from './components/HomepageImageList/HomepageImageList';

const children = vi.hoisted(() => ({
  list: null as ComponentProps<typeof HomepageImageList> | null,
}));

vi.mock('./components/HomepageImageList/HomepageImageList', () => ({
  default: (props: ComponentProps<typeof HomepageImageList>) => {
    children.list = props;
    return <div data-testid="image-list" />;
  },
}));

vi.mock('./api/manageHomepage.api', () => ({
  createHomepageImage: vi.fn(),
  deleteHomepageImage: vi.fn(),
  getManagedHomepage: vi.fn(),
  reorderHomepageImages: vi.fn(),
  setHomepageImage: vi.fn(),
}));

const image: HomepageImage = {
  id: 'image-1',
  imageUrl: '/adventure_bay.png',
  mobileUrl: '/adventure_bay-mobile.webp',
  thumbnailUrl: '/adventure_bay.png',
  altText: 'Youth group trip',
  caption: 'Adventure Bay trip.',
  displayOrder: 0,
  createdAt: '2026-07-27T12:00:00.000Z',
};
const otherImage: HomepageImage = { ...image, id: 'image-2', caption: 'Workshop.', displayOrder: 1 };

describe('Images', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    children.list = null;
    vi.mocked(getManagedHomepage).mockResolvedValue({ images: [image, otherImage] });
  });

  // Entry and readiness.
  it('does not expose write controls while an image reorder is saving', async () => {
    vi.mocked(reorderHomepageImages).mockReturnValue(new Promise(() => {}));
    await renderPage();

    await act(async () => { void children.list!.onReorder('image-2', 'image-1'); });

    expect(screen.getByRole('button', { name: '+ Add' })).toBeDisabled();
    expect(children.list?.mutationsPending).toBe(true);
  });

  // Commands and dialogs.
  it('shows the new image after it is added', async () => {
    const user = userEvent.setup();
    const savedImage = { ...image, id: 'image-3', caption: 'New event.', displayOrder: 2 };
    vi.mocked(createHomepageImage).mockResolvedValue(savedImage);
    await renderPage();

    await user.click(screen.getByRole('button', { name: '+ Add' }));
    await user.upload(screen.getByLabelText('Image'), new File(['image'], 'event.webp', { type: 'image/webp' }));
    const caption = screen.getByLabelText('Caption');
    await user.type(caption, 'New event.');
    fireEvent.submit(caption.closest('form')!);

    await waitFor(() => expect(children.list?.images).toEqual([image, otherImage, savedImage]));
  });

  it('shows the saved caption after an image is edited', async () => {
    const savedImage = { ...image, caption: 'Updated trip.' };
    vi.mocked(setHomepageImage).mockResolvedValue(savedImage);
    await renderPage();

    act(() => children.list!.onEdit(image));
    const caption = screen.getByLabelText('Caption');
    fireEvent.change(caption, { target: { value: 'Updated trip.' } });
    fireEvent.submit(caption.closest('form')!);

    await waitFor(() => expect(children.list?.images).toEqual([savedImage, otherImage]));
  });

  it('deletes the confirmed image and shows the remaining images', async () => {
    vi.mocked(deleteHomepageImage).mockResolvedValue(undefined);
    await renderPage();

    act(() => children.list!.onDelete(image));
    vi.mocked(getManagedHomepage).mockResolvedValue({ images: [otherImage] });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(children.list?.images).toEqual([otherImage]));
  });
});

/**
 * Renders image management and waits for its saved images.
 * @example await renderPage() // image management with both saved images loaded
 */
async function renderPage() {
  render(<Images />);
  await waitFor(() => expect(children.list?.images).toHaveLength(2));
}
