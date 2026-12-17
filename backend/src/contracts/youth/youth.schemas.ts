import { z } from 'zod';
import { cursorListFields } from '../common/validation/queryParams.ts';
import { dateOfBirthSchema } from '../common/validation/dateOfBirth.ts';
import { contactRelationshipSchema, emailSchema, phoneNumberSchema } from '../common/validation/contact.ts';
import { attendanceStatusSchema } from '../common/validation/programming.ts';
import { attendanceQuerySchema, attendanceYouthIdsSchema } from '../programming/programs/programCycle.schemas.ts';

const youthContactSchema = z.object({
  id: z.string().uuid('Invalid contact ID').optional(),
  phoneNumber: phoneNumberSchema,
  type: contactRelationshipSchema.default('parent'),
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

export const youthQuerySchema = {
  querystring: z.object({
    id: z.string().uuid('Invalid youth ID').optional(),
    search: z.string().trim().max(120).optional().default(''),
    programIds: commaSeparated(z.string().uuid('Invalid program ID')),
    cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID')),
    schoolIds: commaSeparated(z.string().uuid('Invalid school ID')),
    ...cursorListFields(['firstName', 'lastName', 'dateOfBirth', 'school', 'activeProgram'], 'firstName', 'asc'),
  }),
};

export const youthAttendanceSchema = {
  querystring: attendanceQuerySchema.extend({ youthIds: attendanceYouthIdsSchema }),
};

export const setAttendanceSchema = {
  params: z.object({
    id: z.string().uuid('Invalid youth ID'),
    programId: z.string().uuid('Invalid program ID'),
    cycleId: z.string().uuid('Invalid cycle ID'),
  }),
  body: z.object({
    records: z.array(z.object({
      sessionId: z.string().uuid('Invalid session ID'),
      status: attendanceStatusSchema.nullable(),
      notes: z.string().trim().max(5000).nullable().optional(),
    })).max(250).refine(
      records => new Set(records.map(record => record.sessionId)).size === records.length,
      { message: 'Attendance records must contain unique sessions' },
    ),
  }),
};

export type SetYouthAttendanceInput = z.infer<typeof setAttendanceSchema.body>;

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
};

export type SetYouthInput = z.infer<typeof setYouthSchema.body>;
