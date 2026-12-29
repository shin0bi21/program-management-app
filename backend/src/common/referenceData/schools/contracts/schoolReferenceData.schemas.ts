import { z } from 'zod';

export const schoolReferenceSchema = z.object({
  id: z.string(),
  name: z.string(),
});

export const schoolReferenceDataSchema = {
  response: { 200: z.array(schoolReferenceSchema) },
};

export type SchoolReference = z.infer<typeof schoolReferenceSchema>;
