import { useAuth } from '../../../auth/session';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import MessageOverlay from '../../../common/components/MessageOverlay/MessageOverlay';
import Button from '../../../common/components/Button/Button';
import ConfirmModal from '../../../common/components/ConfirmModal/ConfirmModal';

import HomepageImageList from './components/HomepageImageList/HomepageImageList';
import HomepageImageModal from './components/HomepageImageModal/HomepageImageModal';
import useOpenModal from '../../../common/components/Modal/hooks/useOpenModal';
import type { HomepageImage } from '../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';
import { useManagedHomepage } from './hooks/useManagedHomepage';

/**
 * Displays homepage image management and connects permission-gated editing to saved records.
 * @example <Images /> // managed image list and image/delete dialogs
 */
export default function Images() {
  const { permissions } = useAuth();
  const canWrite = permissions.includes('write:homepage');

  const homepage = useManagedHomepage();

  const openModal = useOpenModal(canWrite ? 'editable' : undefined);

  /** Opens the image editor for a new upload or an existing caption. */
  const openEditor = (image?: HomepageImage) => {
    if (canWrite) openModal(HomepageImageModal, { image, onSave: homepage.saveImage });
  };

  /** Confirms deletion of the selected homepage image. */
  const requestDelete = (image: HomepageImage) => {
    if (!canWrite) return;

    openModal(ConfirmModal, {
      title: 'Delete Homepage Image',
      message: `Delete “${image.caption}”? This cannot be undone.`,
      action: 'delete',
      onConfirm: () => homepage.deleteImage(image.id),
    });
  };

  // Page messages.
  const pageMessages = [homepage.error ? {
    message: homepage.error,
    action: { label: 'Retry', onClick: homepage.refresh },
  } : null];

  // Page body.
  const body = (
    <HomepageImageList
      images={homepage.images}
      loading={homepage.loading}
      error={homepage.error}
      onEdit={openEditor}
      onDelete={requestDelete}
      onReorder={homepage.reorderImages}
      canWrite={canWrite}
      mutationsPending={homepage.reordering}
    />
  );

  // Actions and dialogs.
  const addImageAction = canWrite && (
    <Button disabled={homepage.reordering} onClick={() => openEditor()}>+ Add</Button>
  );

  return <>
    <MessageOverlay messages={pageMessages} />
    <PageContainer
      title="Images"
      fillViewport
      ariaLabel="Homepage image management"
      table={body}
      actions={addImageAction}
    />
  </>;
}
