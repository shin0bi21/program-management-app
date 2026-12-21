import { z } from 'zod';
import { taskSchema } from '../../common/contracts/task.schemas.ts';

export const assignedTaskQuerySchema = {
  querystring: z.object({
    staffId: z.string().uuid('Invalid staff ID').optional(),
  }),
  response: { 200: z.array(taskSchema) },
};

export type AssignedTaskQuery = z.infer<typeof assignedTaskQuerySchema.querystring>;
