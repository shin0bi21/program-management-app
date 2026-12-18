import { z } from 'zod';

const preferenceKeys = [
  'account-filters',
  'youth-profile-filters',
  'session-filters',
  'hours-filters',
  'program-filters',
  'task-preferences',
  'outreach-external-leads-filters',
  'outreach-internal-leads-filters',
] as const;

export type PreferenceKey = (typeof preferenceKeys)[number];

export const preferenceKeySchema = z.enum(preferenceKeys);

const preferenceFiltersSchema = z.record(z.string().min(1), z.array(z.string()));

const preferenceValueSchema = z.strictObject({
  search: z.string(),
  filters: preferenceFiltersSchema,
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
