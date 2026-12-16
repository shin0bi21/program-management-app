import { z } from 'zod';
import { cursorListFields } from '../../../common/validation/queryParams.ts';

const accountRoleSchema = z.enum(['admin', 'project_manager', 'staff', 'youth']);
const accountStatusSchema = z.enum(['active', 'invited', 'inactive']);

function commaSeparatedValues<T extends z.ZodType>(schema: T) {
  return z.preprocess(value => {
    if (value === undefined) return [];
    const values = Array.isArray(value) ? value : [value];
    return values.flatMap(item => typeof item === 'string' ? item.split(',') : item);
  }, z.array(schema).max(10));
}

export const accountQuerySchema = {
  querystring: z.object({
    search: z.string().trim().max(120).optional().default(''),
    roles: commaSeparatedValues(accountRoleSchema),
    statuses: commaSeparatedValues(accountStatusSchema),
    ...cursorListFields(['name', 'email', 'role', 'status', 'createdAt'], 'name', 'asc'),
  }),
};

export const setAccountSchema = {
  body: z.object({
    firstName: z
      .string()
      .min(1, 'First name is required')
      .regex(/^[a-zA-Z\s'-]+$/, 'First name can only contain letters, spaces, hyphens, and apostrophes'),
    lastName: z
      .string()
      .min(1, 'Last name is required')
      .regex(/^[a-zA-Z\s'-]+$/, 'Last name can only contain letters, spaces, hyphens, and apostrophes'),
    email: z.string().email('Invalid email format'),
    role: z.enum(['staff', 'project_manager', 'admin']).optional(),
    programIds: z.array(z.string().uuid('Invalid program ID')).max(100).optional(),
  }).strict().refine(body => !body.programIds || new Set(body.programIds).size === body.programIds.length, {
    message: 'Program assignments must be unique',
    path: ['programIds'],
  }),
};

export type SetAccountInput = z.infer<typeof setAccountSchema.body>;
export type AccountQuery = z.infer<typeof accountQuerySchema.querystring>;

export const accountParamsSchema = {
  params: z.object({ id: z.string().uuid('Invalid account ID') }),
};

export const setAccountStatusSchema = {
  body: z.object({ status: accountStatusSchema.exclude(['invited']) }).strict(),
};

export type SetAccountStatusInput = z.infer<typeof setAccountStatusSchema.body>;
