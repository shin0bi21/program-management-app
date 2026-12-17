import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { authenticate, requirePermission } from '../../../../common/http/authHooks.ts';
import { getTaskTableData } from '../services/table/taskTableService.ts';
import { getTaskCalendarData } from '../services/calendar/taskCalendarService.ts';
import { deleteTask, getAssignedTasks, getTaskReferenceData, setTask, setTaskPlacement, setTaskState } from '../services/taskService.ts';
import {
  assignedTaskQuerySchema,
  setTaskPlacementSchema,
  setTaskSchema,
  setTaskStateSchema,
  taskCalendarQuerySchema,
  taskListQuerySchema,
  taskParamsSchema,
} from '../../../../contracts/staff/tasks/task.schemas.ts';
import { taskAssigneeGuard } from '../policies/task.policies.ts';

/**
 * Task reads, full-record saves, calendar placement, state changes, and deletes under `/api/tasks`.
 * @example await app.register(taskRoutes, { prefix: '/api/tasks' });
 */
const taskRoutes: FastifyPluginAsyncZod = async app => {
  const read = [authenticate, requirePermission('read:tasks'), app.limits.general];
  const write = [authenticate, requirePermission('write:tasks'), app.limits.general];

  app.get('/', { preValidation: read, schema: assignedTaskQuerySchema }, request => (
    getAssignedTasks(request.user, request.query)
  ));
  app.get('/calendar', { preValidation: read, schema: taskCalendarQuerySchema }, request => (
    getTaskCalendarData(request.user, request.query)
  ));
  app.get('/list', { preValidation: read, schema: taskListQuerySchema }, request => getTaskTableData(request.user, request.query));
  app.get('/reference-data', { preValidation: read }, async () => getTaskReferenceData());

  app.post('/', { preValidation: write, preHandler: taskAssigneeGuard, schema: setTaskSchema }, async (request, reply) => (
    reply.code(201).send(await setTask(request.body, request.user))
  ));
  app.put('/:id', { preValidation: write, preHandler: taskAssigneeGuard, schema: { ...taskParamsSchema, ...setTaskSchema } }, request => (
    setTask(request.body, request.user, request.params.id)
  ));
  app.patch('/:id/placement', { preValidation: write, preHandler: taskAssigneeGuard, schema: { ...taskParamsSchema, ...setTaskPlacementSchema } }, request => (
    setTaskPlacement(request.params.id, request.body, request.user)
  ));
  app.patch('/:id/state', { preValidation: write, schema: { ...taskParamsSchema, ...setTaskStateSchema } }, request => (
    setTaskState(request.params.id, request.body.state, request.user)
  ));
  app.delete('/:id', { preValidation: write, schema: taskParamsSchema }, async (request, reply) => {
    await deleteTask(request.params.id, request.user);
    return reply.code(204).send();
  });
};

export default taskRoutes;
