import { z } from 'zod';
import { hasOrderedCalendarBounds, hasPairedCalendarBounds } from '../../../../../common/contracts/validation/dateRange.ts';
import { hoursDateFiltersSchema, hoursSchema } from '../../common/contracts/hours.schemas.ts';

export const hoursCalendarQuerySchema = {
  querystring: hoursDateFiltersSchema.refine(hasPairedCalendarBounds, {
    message: 'Start and end dates must be provided together',
    path: ['end'],
  }).refine(hasOrderedCalendarBounds, {
    message: 'Start date must be on or before end date',
    path: ['end'],
  }),
  response: { 200: z.array(hoursSchema) },
};

export type HoursCalendarQuery = z.infer<typeof hoursCalendarQuerySchema.querystring>;
