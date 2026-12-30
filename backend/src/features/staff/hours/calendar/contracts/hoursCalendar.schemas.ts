import { z } from 'zod';
import { calendarDateSchema, withCalendarRange } from '../../../../../common/contracts/validation/dateRange.ts';
import { hoursFiltersSchema, hoursSchema } from '../../common/contracts/hours.schemas.ts';

export const hoursCalendarQuerySchema = {
  querystring: withCalendarRange(hoursFiltersSchema.extend({
    start: calendarDateSchema('Start date'),
    end: calendarDateSchema('End date'),
  })),
  response: { 200: z.array(hoursSchema) },
};

export type HoursCalendarQuery = z.infer<typeof hoursCalendarQuerySchema.querystring>;
