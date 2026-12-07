import { z } from 'zod';

const imageFields = z.object({
  caption: z.string().trim().min(1, 'Caption is required').max(500),
});

export const createHomepageImageSchema = {
  body: imageFields,
};

export const updateHomepageImageSchema = {
  params: z.object({ imageId: z.string().uuid('Invalid image ID') }),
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

export type CreateHomepageImageInput = z.infer<typeof createHomepageImageSchema.body>;
export type UpdateHomepageImageInput = z.infer<typeof updateHomepageImageSchema.body>;
export type ReorderHomepageImagesInput = z.infer<typeof reorderHomepageImagesSchema.body>;
