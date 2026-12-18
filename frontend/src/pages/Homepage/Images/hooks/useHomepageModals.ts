import { useState } from 'react';

import type { ConfirmAction } from '../../../../common/components/ConfirmModal/types';

import type { HomepageImage } from '../../../../../../backend/src/features/homepage/contracts/homepage.schemas';

interface UseHomepageModalsOptions {
  deleteImage: (imageId: string) => Promise<void>;
}

/**
 * Owns the active image target and captured deletion confirmation for this page.
 * @param options - Action that removes the confirmed saved image.
 * @example useHomepageModals({ deleteImage }).image.openNew() // opens an empty upload form
 */
export function useHomepageModals({ deleteImage }: UseHomepageModalsOptions) {
  const [imageTarget, setImageTarget] = useState<HomepageImage | 'new' | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  const openNewImage = () => setImageTarget('new');
  const openImage = (image: HomepageImage) => setImageTarget(image);
  const closeImage = () => setImageTarget(null);

  const confirmDeleteImage = (image: HomepageImage) => setConfirmAction({
    title: 'Delete Homepage Image',
    message: `Delete “${image.caption}”? This cannot be undone.`,
    action: 'delete',
    onConfirm: () => deleteImage(image.id),
  });

  const closeConfirmation = () => setConfirmAction(null);

  return {
    image: {
      target: imageTarget === 'new' ? null : imageTarget,
      open: imageTarget !== null,
      openNew: openNewImage,
      openEdit: openImage,
      close: closeImage,
    },
    deletion: {
      action: confirmAction,
      open: confirmDeleteImage,
      close: closeConfirmation,
    },
  };
}
