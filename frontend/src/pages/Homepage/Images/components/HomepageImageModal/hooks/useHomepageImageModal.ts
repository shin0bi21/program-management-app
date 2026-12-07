import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { getFormSubmitStatus, type ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../../http/errors';
import { createHomepageImage, updateHomepageImage } from '../../../api/manageHomepage.api';
import type { ManagedHomepageImage } from '../../../types';

interface UseHomepageImageModalOptions {
  image: ManagedHomepageImage | null;
  onSaved: (image: ManagedHomepageImage) => Promise<void>;
}

/**
 * Saves an image upload or caption and waits for the owner to reconcile the returned record.
 * @param options - Saved edit snapshot and authoritative save callback for the mounted form.
 * @example useHomepageImageModal({ image, onSaved }) // caption-edit workflow
 */
export default function useHomepageImageModal({
  image,
  onSaved,
}: UseHomepageImageModalOptions) {
  const [successMessage, setSuccessMessage] = useState('');
  const { register, setValue, handleSubmit, setError, formState } = useForm<{ image?: FileList; caption: string }>({
    defaultValues: { caption: image?.caption ?? '' },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);

  /**
   * Saves the caption and optional upload, forwarding the server's complete image.
   * @example await submit() // saves and reconciles before reporting success
   */
  const submit = handleSubmit(async draft => {
    const caption = draft.caption.trim();
    const selectedFile = draft.image?.[0];
    let savedImage: ManagedHomepageImage;
    try {
      if (image) {
        savedImage = await updateHomepageImage(image.id, { caption });
      } else {
        if (!selectedFile?.size) throw new Error('Choose an image to upload');
        savedImage = await createHomepageImage({ image: selectedFile, caption });
      }
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save homepage image') });
      return;
    }

    let message = '';
    try {
      await onSaved(savedImage);
    } catch {
      message = 'Homepage image was saved, but the page could not refresh. Reload to see it.';
    }
    setSuccessMessage(message);
  });

  const action: ModalAction = image ? 'update' : 'add';
  return {
    submitStatus,
    action,
    statusMessages: {
      submitting: image ? 'Saving homepage image...' : 'Uploading homepage image...',
      success: successMessage,
      error,
    },
    isFormLocked: submitStatus === 'submitting' || submitStatus === 'success',
    register,
    setValue,
    submit,
  };
}
