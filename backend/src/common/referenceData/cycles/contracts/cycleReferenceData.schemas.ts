import { z } from 'zod';

export const cycleStatusSchema = z.enum(['upcoming', 'active', 'completed']);

/** A cycle with its inclusive date bounds and where today falls in them. */
export const cycleReferenceSchema = z.object({
  id: z.string(),
  title: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  status: cycleStatusSchema,
});

export const cycleReferenceDataSchema = {
  response: { 200: z.array(cycleReferenceSchema) },
};

export type CycleReference = z.infer<typeof cycleReferenceSchema>;
