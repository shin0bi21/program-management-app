import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../../../../common/contracts/validation/queryParams.ts';
import { sessionFiltersSchema, sessionSchema } from '../../common/contracts/session.schemas.ts';

export const sessionSortKeySchema = z.enum(['program', 'cycle', 'title', 'date', 'startTime', 'endTime', 'type', 'status']);

export const sessionTableQuerySchema = {
  querystring: sessionFiltersSchema.extend(cursorListFields(sessionSortKeySchema.options, 'date', 'desc')),
  response: { 200: cursorPageSchema(sessionSchema) },
};

export type SessionSortKey = z.infer<typeof sessionSortKeySchema>;
export type SessionTableQuery = z.infer<typeof sessionTableQuerySchema.querystring>;
