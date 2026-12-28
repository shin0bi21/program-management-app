import { z } from 'zod';

const preferenceKeys = [
  'account-preferences',
  'youth-preferences',
  'program-preferences',
  'session-preferences',
  'hours-preferences',
  'task-preferences',
  'external-leads-preferences',
  'internal-leads-preferences',
] as const;

export type PreferenceKey = (typeof preferenceKeys)[number];

export const preferenceKeySchema = z.enum(preferenceKeys);

const preferenceSearchSchema = z.string();
const preferenceFiltersSchema = z.record(z.string().min(1), z.array(z.string()));

const preferenceValueSchema = z.strictObject({
  search: preferenceSearchSchema.optional(),
  filters: preferenceFiltersSchema.optional(),
});

export type PreferenceValue = z.infer<typeof preferenceValueSchema>;

export const getPreferenceSchema = {
  params: z.object({ preferenceKey: preferenceKeySchema }),
  response: { 200: preferenceValueSchema.nullable() },
};

export const setPreferenceSchema = {
  params: z.object({ preferenceKey: preferenceKeySchema }),
  body: preferenceValueSchema,
  response: { 200: preferenceValueSchema },
};
