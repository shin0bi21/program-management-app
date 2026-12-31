import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../../../../common/contracts/validation/queryParams.ts';
import { leadFiltersSchema, leadSchema } from '../../common/contracts/lead.schemas.ts';

export const leadSortKeySchema = z.enum(['firstName', 'lastName', 'dateOfBirth', 'school', 'status', 'created']);

export const leadTableQuerySchema = {
  querystring: leadFiltersSchema.extend(cursorListFields(leadSortKeySchema.options, 'created', 'desc')),
  response: { 200: cursorPageSchema(leadSchema) },
};

export type LeadSortKey = z.infer<typeof leadSortKeySchema>;
export type LeadTableQuery = z.infer<typeof leadTableQuerySchema.querystring>;
