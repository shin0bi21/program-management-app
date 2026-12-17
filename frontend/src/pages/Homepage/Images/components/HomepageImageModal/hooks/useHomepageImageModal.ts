import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';

import { setHomepageImageSchema, type SetHomepageImageInput } from '../../../../../../../../backend/src/contracts/homepage/homepage.schemas';
import type { ModalAction } from '../../../../../../common/components/Modal/submitStatus';
import type { SaveHomepageImageInput } from '../../../api/manageHomepage.api';
import type { HomepageImage } from '../../../../common/homepageImage';

export interface UseHomepageImageModalOptions {
  image: HomepageImage | null;
  onSave: (input: SaveHomepageImageInput, imageId?: HomepageImage['id']) => Promise<void>;
}

/**
 * Owns one image upload or caption-edit draft and hands the validated image to the owner's save.
 * @param options - Saved image when editing, and the owner's save.
 * @example useHomepageImageModal({ image, onSave }) // caption-edit workflow
 */
export default function useHomepageImageModal({ image, onSave }: UseHomepageImageModalOptions) {
  const form = useForm<SetHomepageImageInput & { image?: FileList }, unknown, SetHomepageImageInput>({
    resolver: zodResolver(setHomepageImageSchema.body),
    defaultValues: { caption: image?.caption ?? '' },
  });
  const save = useMutation({
    mutationFn: (input: SaveHomepageImageInput) => onSave(input, image?.id),
  });

  const action: ModalAction = image ? 'update' : 'add';
  return {
    register: form.register,
    errors: form.formState.errors,
    save,
    action,
    statusMessages: {
      pending: image ? 'Saving homepage image...' : 'Uploading homepage image...',
      error: 'Could not save homepage image',
    },
    submit: form.handleSubmit(input => {
      const file = form.getValues('image')?.[0];
      save.mutate(file ? { ...input, image: file } : input);
    }),
  };
}
