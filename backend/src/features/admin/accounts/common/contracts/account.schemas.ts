import { z } from 'zod';
import { commaSeparated, cursorListFields, cursorPageSchema } from '../../../../../common/contracts/validation/queryParams.ts';
import { emailSchema } from '../../../../../common/contracts/validation/contact.ts';
import { optionSchema } from '../../../../../common/referenceData/contracts/referenceData.schemas.ts';

export const staffRoleSchema = z.enum(['staff', 'project_manager', 'admin'], { error: 'Select a role' });
export const accountRoleSchema = z.enum([...staffRoleSchema.options, 'youth']);
export const accountStatusSchema = z.enum(['invited', 'active', 'inactive']);

export const accountSortKeySchema = z.enum(['name', 'email', 'role', 'status', 'createdAt']);

const accountFiltersSchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  roles: commaSeparated(accountRoleSchema, 10),
  statuses: commaSeparated(accountStatusSchema, 10),
});

/** An account with its login email, role, status and program assignments. */
const accountSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  createdAt: z.string(),
  email: z.string(),
  status: accountStatusSchema,
  statusLabel: z.string(),
  role: accountRoleSchema,
  roleLabel: z.string(),
  programIds: z.array(z.string()),
});

export const accountReferenceDataSchema = {
  response: {
    200: z.object({
      roles: z.array(optionSchema(accountRoleSchema)),
      statuses: z.array(optionSchema(accountStatusSchema)),
    }),
  },
};

export const accountQuerySchema = {
  querystring: accountFiltersSchema.extend(cursorListFields(accountSortKeySchema.options, 'name', 'asc')),
  response: { 200: cursorPageSchema(accountSchema) },
};

export const setAccountSchema = {
  body: z.object({
    firstName: z
      .string()
      .trim()
      .min(1, 'First name is required')
      .max(120, 'First name is too long')
      .regex(/^[a-zA-Z\s'-]+$/, 'First name can only contain letters, spaces, hyphens, and apostrophes'),
    lastName: z
      .string()
      .trim()
      .min(1, 'Last name is required')
      .max(120, 'Last name is too long')
      .regex(/^[a-zA-Z\s'-]+$/, 'Last name can only contain letters, spaces, hyphens, and apostrophes'),
    email: emailSchema,
    role: staffRoleSchema.optional(),
    programIds: z.array(z.string().uuid('Invalid program ID')).max(100).optional(),
  }).strict().refine(body => !body.programIds || new Set(body.programIds).size === body.programIds.length, {
    message: 'Program assignments must be unique',
    path: ['programIds'],
  }),
  response: { 200: accountSchema, 201: accountSchema },
};

export type AccountRole = z.infer<typeof accountRoleSchema>;
export type AccountStatus = z.infer<typeof accountStatusSchema>;
export type Account = z.infer<typeof accountSchema>;
export type AccountFilters = z.infer<typeof accountFiltersSchema>;
export type AccountSortKey = z.infer<typeof accountSortKeySchema>;
export type SetAccountInput = z.infer<typeof setAccountSchema.body>;
export type AccountQuery = z.infer<typeof accountQuerySchema.querystring>;

export const accountParamsSchema = {
  params: z.object({ id: z.string().uuid('Invalid account ID') }),
};

export const setAccountStatusSchema = {
  body: z.object({ status: accountStatusSchema.exclude(['invited']) }).strict(),
  response: { 200: accountSchema },
};

export type SetAccountStatusInput = z.infer<typeof setAccountStatusSchema.body>;

export const accountPhotoSchema = {
  response: { 200: z.object({ photoUrl: z.string().nullable() }) },
};

export const userPhotoFileParamsSchema = {
  params: z.object({
    userId: z.string().uuid('Invalid user ID'),
    variant: z.enum(['original', 'thumbnail', 'mobile', 'display']),
  }),
};

export type AccountPhoto = z.infer<typeof accountPhotoSchema.response[200]>;
export type AccountReferenceData = z.infer<typeof accountReferenceDataSchema.response[200]>;

export const ACCOUNT_ROLE_OPTIONS = [
  { id: 'staff', name: 'Staff' },
  { id: 'project_manager', name: 'Project Manager' },
  { id: 'admin', name: 'Admin' },
  { id: 'youth', name: 'Youth' },
] satisfies AccountReferenceData['roles'];

export const ACCOUNT_STATUS_OPTIONS = [
  { id: 'invited', name: 'Invited' },
  { id: 'active', name: 'Active' },
  { id: 'inactive', name: 'Inactive' },
] satisfies AccountReferenceData['statuses'];
