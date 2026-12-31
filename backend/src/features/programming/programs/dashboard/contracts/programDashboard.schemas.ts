import { z } from 'zod';
import { programParamsSchema } from '../../common/contracts/program.schemas.ts';
import { programCycleAssignmentSchema } from '../../common/contracts/programCycle.schemas.ts';

export const programOverviewSchema = {
  ...programParamsSchema,
  response: {
    200: z.object({
      /** Null when none of the program's cycles are active today. */
      currentCycle: programCycleAssignmentSchema.extend({
        /** Percent attended. Null without marked attendance, or without permission to read attendance. */
        averageAttendance: z.number().nullable(),
      }).nullable(),
    }),
  },
};

export type ProgramOverview = z.infer<typeof programOverviewSchema.response[200]>;
