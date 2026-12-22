import { z } from 'zod';
import { calendarDateSchema, withCalendarRange } from '../../../../../common/contracts/validation/dateRange.ts';
import { sessionFiltersSchema, sessionSchema } from '../../common/contracts/session.schemas.ts';

export const sessionCalendarQuerySchema = {
  querystring: withCalendarRange(sessionFiltersSchema.extend({
    start: calendarDateSchema('Start date'),
    end: calendarDateSchema('End date'),
  })),
  response: { 200: z.array(sessionSchema) },
};

export type SessionCalendarQuery = z.infer<typeof sessionCalendarQuerySchema.querystring>;
