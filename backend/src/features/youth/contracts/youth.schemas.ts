import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../../common/contracts/validation/queryParams.ts';
import { dateOfBirthSchema } from '../../../common/contracts/validation/dateOfBirth.ts';
import { contactRelationshipSchema, emailSchema, phoneNumberSchema } from '../../../common/contracts/validation/contact.ts';
import { accountStatusSchema } from '../../settings/accounts/contracts/account.schemas.ts';

const youthContactSchema = z.object({
  id: z.string().uuid('Invalid contact ID').optional(),
  phoneNumber: phoneNumberSchema,
  type: contactRelationshipSchema.default('parent'),
});

/** A youth profile with its account, active program, addresses and contacts, as every youth read returns it. */
export const youthProfileSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  createdAt: z.string(),
  dateOfBirth: z.string().nullable(),
  schoolId: z.string().nullable(),
  schoolName: z.string().nullable(),
  account: z.object({ email: z.string(), status: accountStatusSchema }).nullable(),
  activeProgram: z.object({ programId: z.string(), program: z.string() }).nullable(),
  addresses: z.array(z.object({ id: z.string(), address: z.string() })).nullable(),
  contacts: z.array(z.object({
    id: z.string(),
    phoneNumber: z.string().nullable(),
    type: contactRelationshipSchema,
  })).nullable(),
});

export const youthParamsSchema = {
  params: z.object({ id: z.string().uuid('Invalid youth ID') }),
};

export const setYouthContactsSchema = {
  ...youthParamsSchema,
  body: z.object({
    contacts: z.array(youthContactSchema).refine(contacts => {
      const ids = contacts.flatMap(contact => contact.id ? [contact.id] : []);
      return new Set(ids).size === ids.length;
    }, { message: 'Contacts cannot contain duplicate IDs' }),
  }).strict(),
  response: { 200: youthProfileSchema },
};

export type SetYouthContactsInput = z.infer<typeof setYouthContactsSchema.body>;

/**
 * Accepts query selections as comma-separated text or repeated query parameters.
 * @param schema - Validation to apply to each selected value, such as a program UUID.
 * @returns A parser that defaults missing selections to an empty list and allows at most 20 values.
 * @example commaSeparated(z.string().uuid()) // parser for a list of selected IDs
 */
const commaSeparated = (schema: z.ZodType<string>) => z.preprocess(value => {
  if (value === undefined) return [];
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap(item => typeof item === 'string' ? item.split(',') : item);
}, z.array(schema).max(20));

export const youthSortKeySchema = z.enum(['firstName', 'lastName', 'dateOfBirth', 'school', 'activeProgram']);

const youthFiltersSchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  programIds: commaSeparated(z.string().uuid('Invalid program ID')),
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
  schoolIds: commaSeparated(z.string().uuid('Invalid school ID')),
});

export const youthQuerySchema = {
  querystring: youthFiltersSchema.extend({
    id: z.string().uuid('Invalid youth ID').optional(),
    ...cursorListFields(youthSortKeySchema.options, 'firstName', 'asc'),
  }),
  // A selected ID returns that profile; otherwise the filtered page.
  response: { 200: z.union([youthProfileSchema, cursorPageSchema(youthProfileSchema)]) },
};

export type YouthProfile = z.infer<typeof youthProfileSchema>;
export type YouthFilters = z.infer<typeof youthFiltersSchema>;
export type YouthSortKey = z.infer<typeof youthSortKeySchema>;
export type YouthQuery = z.infer<typeof youthQuerySchema.querystring>;

export const setYouthSchema = {
  body: z.object({
    firstName: z.string().trim().min(1, 'First name is required').max(120, 'First name is too long'),
    lastName: z.string().trim().min(1, 'Last name is required').max(120, 'Last name is too long'),
    email: emailSchema.optional(),
    dateOfBirth: dateOfBirthSchema.nullable().optional(),
    schoolId: z.string().uuid('Invalid school ID').optional(),
    addresses: z
      .array(
        z.object({
          id: z.string().uuid('Invalid address ID').optional(),
          address: z.string().trim().min(1, 'Street address is required').max(255, 'Street address is too long'),
        }),
      )
      .optional(),
    contacts: z.array(youthContactSchema).optional(),
  }).strict(),
  response: { 200: youthProfileSchema, 201: youthProfileSchema },
};

export type SetYouthInput = z.infer<typeof setYouthSchema.body>;
