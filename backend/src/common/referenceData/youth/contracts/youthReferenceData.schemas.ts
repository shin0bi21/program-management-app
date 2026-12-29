import { z } from 'zod';

export const youthReferenceSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
});

export const youthReferenceDataSchema = {
  response: { 200: z.array(youthReferenceSchema) },
};

export type YouthReference = z.infer<typeof youthReferenceSchema>;
