import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import Images from './Images';
import {
  createHomepageImage,
  deleteHomepageImage,
  getManagedHomepage,
  reorderHomepageImages,
} from './api/manageHomepage.api';
import type { HomepageImage } from '../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';
import type HomepageImageList from './components/HomepageImageList/HomepageImageList';
import type HomepageImageModal from './components/HomepageImageModal/HomepageImageModal';

const children = vi.hoisted(() => ({
  list: null as ComponentProps<typeof HomepageImageList> | null,
  editor: null as ComponentProps<typeof HomepageImageModal> | null,
}));

vi.mock('./components/HomepageImageList/HomepageImageList', () => ({
  default: (props: ComponentProps<typeof HomepageImageList>) => {
    children.list = props;
    return <div data-testid="image-list" />;
  },
}));
vi.mock('./components/HomepageImageModal/HomepageImageModal', () => ({
  default: (props: ComponentProps<typeof HomepageImageModal>) => {
    children.editor = props;
    return <div role="dialog" aria-label="Image editor" />;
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

const auth = vi.hoisted(() => ({ permissions: ['read:homepage', 'write:homepage'] as string[] }));
vi.mock('../../../auth/session', () => ({ useAuth: () => auth }));

describe('Images', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    children.list = null;
    children.editor = null;
    auth.permissions = ['read:homepage', 'write:homepage'];
    vi.mocked(getManagedHomepage).mockResolvedValue({ images: [image, otherImage] });
  });

  // Entry and readiness.
  it('keeps homepage content readable and removes write entry points for read-only users', async () => {
    auth.permissions = ['read:homepage'];
    await renderPage();

    expect(children.list?.canWrite).toBe(false);
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
  });

  it('does not expose write controls while an image reorder is saving', async () => {
    vi.mocked(reorderHomepageImages).mockReturnValue(new Promise(() => {}));
    await renderPage();

    await act(async () => { void children.list!.onReorder('image-2', 'image-1'); });

    expect(reorderHomepageImages).toHaveBeenCalledWith(['image-2', 'image-1']);
    expect(screen.getByRole('button', { name: '+ Add' })).toBeDisabled();
    expect(children.list?.mutationsPending).toBe(true);
  });

  // Commands and dialogs.
  it('adds the image saved from the editor opened in the page header', async () => {
    const savedImage = { ...image, id: 'image-3', caption: 'New event.', displayOrder: 2 };
    vi.mocked(createHomepageImage).mockResolvedValue(savedImage);
    await renderPage();

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByRole('dialog', { name: 'Image editor' })).toBeInTheDocument();
    expect(children.editor?.image).toBeUndefined();

    const input = { caption: 'New event.', image: new File(['image'], 'event.webp', { type: 'image/webp' }) };
    await act(() => children.editor!.onSave(input));

    expect(createHomepageImage).toHaveBeenCalledWith(input);
    await waitFor(() => expect(children.list?.images).toEqual([image, otherImage, savedImage]));
  });

  it('deletes the confirmed image and shows the remaining images', async () => {
    vi.mocked(deleteHomepageImage).mockResolvedValue(undefined);
    await renderPage();

    act(() => children.list!.onDelete(image));
    vi.mocked(getManagedHomepage).mockResolvedValue({ images: [otherImage] });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(children.list?.images).toEqual([otherImage]));
    expect(deleteHomepageImage).toHaveBeenCalledWith('image-1');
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
