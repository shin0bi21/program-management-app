import FormField from '../../../../../common/components/FormField/FormField';
import Modal from '../../../../../common/components/Modal/Modal';
import useHomepageImageModal, { type UseHomepageImageModalOptions } from './hooks/useHomepageImageModal';

interface HomepageImageModalProps extends UseHomepageImageModalOptions {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Mounts a supplied caption editor or empty upload form while the dialog is open.
 * @param props - Saved edit snapshot, dialog visibility, and close/reconciliation callbacks.
 * @example <HomepageImageModal image={image} isOpen onClose={close} onSaved={saveImage} />
 */
export default function HomepageImageModal({ isOpen, ...props }: HomepageImageModalProps) {
  return isOpen ? <ImageForm key={props.image?.id ?? 'new'} {...props} /> : null;
}

/**
 * Owns one supplied caption or empty upload until close or completed save feedback.
 * @param props - Saved image, if editing, and close/reconciliation callbacks.
 * @example <ImageForm image={image} onClose={close} onSaved={saveImage} />
 */
function ImageForm(props: Omit<HomepageImageModalProps, 'isOpen'>) {
  const form = useHomepageImageModal(props);

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title="Manage Images"
      formId="homepage-image-form"
      status={form.submitStatus}
      statusMessages={form.statusMessages}
      action={form.action}
    >
      <form id="homepage-image-form" onSubmit={form.submit}>
        {!props.image && (
          <FormField id="homepage-image-file" label="Image">
            <input
              id="homepage-image-file"
              {...form.register('image')}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
            />
          </FormField>
        )}
        <FormField id="homepage-image-caption" label="Caption">
          <textarea
            id="homepage-image-caption"
            {...form.register('caption')}
            rows={3}
            maxLength={500}
            required
          />
        </FormField>
      </form>
    </Modal>
  );
}
