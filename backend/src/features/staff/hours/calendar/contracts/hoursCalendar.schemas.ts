import { z } from 'zod';
import { withCalendarRange } from '../../../../../common/contracts/validation/dateRange.ts';
import { hoursDateFiltersSchema, hoursSchema } from '../../common/contracts/hours.schemas.ts';

export const hoursCalendarQuerySchema = {
  querystring: withCalendarRange(hoursDateFiltersSchema),
  response: { 200: z.array(hoursSchema) },
};

export type HoursCalendarQuery = z.infer<typeof hoursCalendarQuerySchema.querystring>;
