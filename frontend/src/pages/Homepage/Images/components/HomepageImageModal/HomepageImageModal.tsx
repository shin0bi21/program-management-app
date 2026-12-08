import type { ReactElement } from 'react';

import FormField from '../../../../../common/components/FormField/FormField';
import Modal from '../../../../../common/components/Modal/Modal';
import type { HomepageImage } from '../../../common/homepageImage';
import useHomepageImageModal from './hooks/useHomepageImageModal';

interface HomepageImageModalProps {
  image: HomepageImage | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (image: HomepageImage) => Promise<void>;
}

/**
 * Mounts a supplied caption editor or empty upload form while the dialog is open.
 * @param props - Saved edit snapshot, dialog visibility, and close/reconciliation callbacks.
 * @example <HomepageImageModal image={image} isOpen onClose={close} onSaved={saveImage} />
 */
export default function HomepageImageModal({ isOpen, ...props }: HomepageImageModalProps): ReactElement | null {
  return isOpen ? <ImageForm key={props.image?.id ?? 'new'} {...props} /> : null;
}

/**
 * Owns one supplied caption or empty upload until close or completed save feedback.
 * @param props - Saved image, if editing, and close/reconciliation callbacks.
 * @example <ImageForm image={image} onClose={close} onSaved={saveImage} />
 */
function ImageForm({ image, onClose, onSaved }: Omit<HomepageImageModalProps, 'isOpen'>) {
  const workflow = useHomepageImageModal({ image, onSaved });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Manage Images"
      formId="homepage-image-form"
      status={workflow.submitStatus}
      statusMessages={workflow.statusMessages}
      action={workflow.action}
    >
      <form id="homepage-image-form" onSubmit={workflow.submit}>
        {!image && (
          <FormField id="homepage-image-file" label="Image">
            <input
              id="homepage-image-file"
              {...workflow.register('image')}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={workflow.isFormLocked}
              required
            />
          </FormField>
        )}
        <FormField id="homepage-image-caption" label="Caption">
          <textarea
            id="homepage-image-caption"
            {...workflow.register('caption')}
            rows={3}
            maxLength={500}
            required
            disabled={workflow.isFormLocked}
          />
        </FormField>
      </form>
    </Modal>
  );
}
