import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../../common/http/authHooks.ts';
import { getProgramCategories } from '../../../../../common/referenceData/services/programCategoryReferenceData.service.ts';
import taskCalendarRoutes from '../../calendar/routes/taskCalendar.routes.ts';
import taskDashboardRoutes from '../../dashboard/routes/taskDashboard.routes.ts';
import taskTableRoutes from '../../table/routes/taskTable.routes.ts';
import {
  setTaskPlacementSchema,
  setTaskSchema,
  setTaskStatusSchema,
  TASK_SCHEDULE_OPTIONS,
  TASK_STATUS_OPTIONS,
  taskParamsSchema,
  taskReferenceDataSchema,
} from '../contracts/task.schemas.ts';
import { taskAssigneeGuard } from '../policies/task.policies.ts';
import { deleteTask, setTask, setTaskPlacement, setTaskStatus } from '../services/task.service.ts';

/**
 * Task reads, full-record saves, calendar placement, status changes, and deletes under `/api/tasks`.
 * @example await app.register(taskRoutes, { prefix: '/api/tasks' });
 */
const taskRoutes: FastifyPluginAsyncZod = async app => {
  const write = [authenticate, requirePermission('write:tasks'), app.limits.general];

  app.register(taskCalendarRoutes);
  app.register(taskTableRoutes);
  app.register(taskDashboardRoutes);

  app.get('/reference-data', {
    preValidation: [authenticate, requirePermission('read:tasks'), app.limits.general],
    schema: taskReferenceDataSchema,
  }, async () => ({
    categories: await getProgramCategories(),
    statuses: TASK_STATUS_OPTIONS,
    schedules: TASK_SCHEDULE_OPTIONS,
  }));

  app.post('/', { preValidation: write, preHandler: taskAssigneeGuard, schema: setTaskSchema }, async (request, reply) => (
    reply.code(201).send(await setTask(request.body, request.user))
  ));
  app.put('/:id', { preValidation: write, preHandler: taskAssigneeGuard, schema: { ...taskParamsSchema, ...setTaskSchema } }, request => (
    setTask(request.body, request.user, request.params.id)
  ));
  app.patch('/:id/placement', { preValidation: write, preHandler: taskAssigneeGuard, schema: { ...taskParamsSchema, ...setTaskPlacementSchema } }, request => (
    setTaskPlacement(request.params.id, request.body, request.user)
  ));
  app.patch('/:id/status', { preValidation: write, schema: { ...taskParamsSchema, ...setTaskStatusSchema } }, request => (
    setTaskStatus(request.params.id, request.body.status, request.user)
  ));
  app.delete('/:id', { preValidation: write, schema: taskParamsSchema }, async (request, reply) => {
    await deleteTask(request.params.id, request.user);
    return reply.code(204).send();
  });
};

export default taskRoutes;
