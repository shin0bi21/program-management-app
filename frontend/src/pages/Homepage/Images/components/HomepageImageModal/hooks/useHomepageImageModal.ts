import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { setHomepageImageSchema, type SetHomepageImageInput } from '../../../../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';
import type { HomepageImageModalProps } from '../HomepageImageModal';
import type { SaveHomepageImageInput } from '../../../api/manageHomepage.api';

/** Initializes the image draft and validates its caption and selected file. */
export default function useHomepageImageModal({ image }: Pick<HomepageImageModalProps, 'image'>) {
  const form = useForm<SetHomepageImageInput & { image?: FileList }, unknown, SetHomepageImageInput>({
    resolver: zodResolver(setHomepageImageSchema.body),
    defaultValues: { caption: image?.caption ?? '' },
  });

  return {
    register: form.register,
    errors: form.formState.errors,
    handleSubmit: (onSubmit: (input: SaveHomepageImageInput) => void) => form.handleSubmit(input => {
      const file = form.getValues('image')?.[0];
      onSubmit(file ? { ...input, image: file } : input);
    }),
  };
}
