import { z } from 'zod';
import { schoolReferenceSchema } from '../../../../common/referenceData/schools/contracts/schoolReferenceData.schemas.ts';

export const setSchoolSchema = {
  body: z.object({
    name: z.string().trim().min(1, 'School name is required').max(200, 'School name is too long'),
  }),
  response: { 200: schoolReferenceSchema, 201: schoolReferenceSchema },
};

export type SetSchoolInput = z.infer<typeof setSchoolSchema.body>;

export const schoolParamsSchema = {
  params: z.object({ id: z.string().uuid('Invalid school ID') }),
};
