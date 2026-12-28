import { z } from 'zod';
import { programScopeSchema } from '../../../../../common/contracts/programScope.schemas.ts';
import { cursorListFields, cursorPageSchema } from '../../../../../common/contracts/validation/queryParams.ts';
import { programFields, programSchema } from '../../common/contracts/program.schemas.ts';

/** Internal programs have no enrollment rule, age range or schedule; the database keeps those null. */
const programTableRowSchema = z.discriminatedUnion('type', [
  programSchema,
  z.object({
    ...programFields,
    type: z.literal('internal'),
    enrollmentRequired: z.null(),
    minAge: z.null(),
    maxAge: z.null(),
    defaultDayOfWeek: z.null(),
    defaultStartTime: z.null(),
    defaultEndTime: z.null(),
  }),
]);

export const programSortKeySchema = z.enum(['title']);

export const programTableQuerySchema = {
  querystring: z.object({
    scope: programScopeSchema.optional(),
    ...cursorListFields(programSortKeySchema.options, 'title', 'asc'),
  }),
  response: { 200: cursorPageSchema(programTableRowSchema) },
};

export type ProgramTableRow = z.infer<typeof programTableRowSchema>;
export type ProgramTableQuery = z.infer<typeof programTableQuerySchema.querystring>;
export type ProgramSortKey = z.infer<typeof programSortKeySchema>;
