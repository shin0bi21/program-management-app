import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../../../../common/contracts/validation/queryParams.ts';
import { hasOrderedCalendarBounds, hasPairedCalendarBounds } from '../../../../../common/contracts/validation/dateRange.ts';
import { hoursDateFiltersSchema, hoursSchema } from '../../common/contracts/hours.schemas.ts';

export const hoursSortKeySchema = z.enum(['firstName', 'lastName', 'date', 'program', 'cycle', 'category', 'hours', 'note']);

export const hoursTableQuerySchema = {
  querystring: hoursDateFiltersSchema.extend(cursorListFields(hoursSortKeySchema.options, 'date', 'desc'))
    .refine(hasPairedCalendarBounds, {
      message: 'Start and end dates must be provided together',
      path: ['end'],
    }).refine(hasOrderedCalendarBounds, {
      message: 'Start date must be on or before end date',
      path: ['end'],
    }),
  response: { 200: cursorPageSchema(hoursSchema) },
};

export type HoursSortKey = z.infer<typeof hoursSortKeySchema>;
export type HoursTableQuery = z.infer<typeof hoursTableQuerySchema.querystring>;
