import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../../../../common/contracts/validation/queryParams.ts';
import { hoursFiltersSchema, hoursSchema } from '../../common/contracts/hours.schemas.ts';

export const hoursSortKeySchema = z.enum(['firstName', 'lastName', 'date', 'program', 'cycle', 'category', 'hours', 'note']);

export const hoursTableQuerySchema = {
  querystring: hoursFiltersSchema.extend(cursorListFields(hoursSortKeySchema.options, 'date', 'desc')),
  response: { 200: cursorPageSchema(hoursSchema) },
};

export type HoursSortKey = z.infer<typeof hoursSortKeySchema>;
export type HoursTableQuery = z.infer<typeof hoursTableQuerySchema.querystring>;
