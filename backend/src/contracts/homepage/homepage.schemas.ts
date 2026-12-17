import { z } from 'zod';

const imageFields = z.object({
  // The caption doubles as the image's alt text, whose column holds 300 characters.
  caption: z.string().trim().min(1, 'Caption is required').max(300, 'Caption must be 300 characters or fewer'),
});

export const setHomepageImageSchema = {
  body: imageFields,
};

export const homepageImageParamsSchema = {
  params: z.object({ imageId: z.string().uuid('Invalid image ID') }),
};

export const homepageImageFileParamsSchema = {
  params: z.object({
    imageId: z.string().uuid('Invalid image ID'),
    variant: z.enum(['thumbnail', 'mobile', 'display']),
  }),
};

export const reorderHomepageImagesSchema = {
  body: z.object({
    imageIds: z
      .array(z.string().uuid('Invalid image ID'))
      .min(1)
      .max(100)
      .refine((imageIds) => new Set(imageIds).size === imageIds.length, {
        message: 'Image order cannot contain duplicates',
      }),
  }),
};

export type SetHomepageImageInput = z.infer<typeof setHomepageImageSchema.body>;
export type ReorderHomepageImagesInput = z.infer<typeof reorderHomepageImagesSchema.body>;
