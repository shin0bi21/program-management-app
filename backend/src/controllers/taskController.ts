import type { Request, Response } from 'express';
import type { AuthRequest } from '../middleware/authMiddleware';
import { getTaskList } from '../services/staff/tasks/taskListService';
import { getTasksCalendarData } from '../services/staff/tasks/taskCalendarService';
import { deleteTask, getAssignedTasks, getTaskReferenceData, setTask, updateTaskPlacement, updateTaskState } from '../services/staff/tasks/taskService';
import type { AssignedTaskQuery, SetTaskInput, TaskCalendarQuery, TaskListQuery } from '../validation/taskSchemas';

export const handleGetAssignedTasks = async (req: Request, res: Response) => {
  const query = req.query as unknown as AssignedTaskQuery;
  res.json(await getAssignedTasks((req as AuthRequest).user!, query));
};

export const handleGetTaskList = async (req: Request, res: Response) => {
  const query = req.query as unknown as TaskListQuery;
  res.json(await getTaskList((req as AuthRequest).user!, query));
};

export const handleGetTasksCalendarData = async (req: Request, res: Response) => {
  const query = req.query as unknown as TaskCalendarQuery;
  res.json(await getTasksCalendarData((req as AuthRequest).user!, query));
};

export const handleGetTaskReferenceData = async (_req: Request, res: Response) => {
  res.json(getTaskReferenceData());
};

/**
 * Creates a task on POST or replaces the supplied ID on PUT; unknown IDs are 404 and closed tasks are 409.
 * @example handleSetTask(req, res) // 201 on create, 200 on update
 */
export const handleSetTask = async (req: Request, res: Response) => {
  const { id } = req.params;
  res.status(id ? 200 : 201).json(await setTask(req.body as SetTaskInput, (req as AuthRequest).user!, id));
};

export const handleUpdateTaskState = async (req: Request, res: Response) => {
  res.json(await updateTaskState(req.params.id, req.body.state, (req as AuthRequest).user!));
};

export const handleUpdateTaskPlacement = async (req: Request, res: Response) => {
  res.json(await updateTaskPlacement(req.params.id, req.body, (req as AuthRequest).user!));
};

export const handleDeleteTask = async (req: Request, res: Response) => {
  await deleteTask(req.params.id, (req as AuthRequest).user!);
  res.status(204).send();
};
