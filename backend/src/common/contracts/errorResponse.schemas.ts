import { z } from 'zod';

/** A single field-level validation failure; nested fields use dot notation, e.g. `body.address.city`. */
const validationDetailSchema = z.object({
  field: z.string(),
  message: z.string(),
});

/** Stable JSON shape of every error response; requestId echoes `X-Request-ID` or the generated identifier. */
export const errorResponseSchema = z.object({
  error: z.string(),
  details: z.array(validationDetailSchema).optional(),
  requestId: z.string(),
});

export type ValidationDetail = z.infer<typeof validationDetailSchema>;
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
