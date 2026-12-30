import FormField from '../../../../../common/components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import useHomepageImageModal, { type UseHomepageImageModalOptions } from './hooks/useHomepageImageModal';

import type { HomepageImage } from '../../../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';
import type { SaveHomepageImageInput } from '../../api/manageHomepage.api';

export interface HomepageImageModalProps extends UseHomepageImageModalOptions {
  onSave: (input: SaveHomepageImageInput, imageId?: HomepageImage['id']) => Promise<void>;
}

/** Supplies the upload or caption-edit form and its save action. */
export default function HomepageImageModal(data: HomepageImageModalProps) {
  return <Modal
    data={data}
    title="Manage Images"
    content={HomepageImageForm}
    onSave={input => data.onSave(input, data.image?.id)}
    successMessage={() => data.image ? 'Updated successfully.' : 'Added successfully.'}
  />;
}

/** Validates the mounted image draft before submitting it. */
function HomepageImageForm(props: ModalContentProps<HomepageImageModalProps, SaveHomepageImageInput>) {
  const form = useHomepageImageModal(props.data);

  return <form id={props.formId} ref={props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
    {!props.data.image && (
      <FormField id="homepage-image-file" label="Image" error={form.errors.image?.message}>
        <input
          id="homepage-image-file"
          {...form.register('image')}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
        />
      </FormField>
    )}
    <FormField id="homepage-image-caption" label="Caption" error={form.errors.caption?.message}>
      <textarea
        id="homepage-image-caption"
        {...form.register('caption')}
        rows={3}
        maxLength={300}
        required
      />
    </FormField>
  </form>;
}
