import { Request, Response } from 'express';
import type { AuthRequest } from '../middleware/authMiddleware';
import { createProgram, updateProgram } from '../services/programService';
import { getProgramList } from '../services/programming/programs/programListService';
import { setProgramCycles } from '../services/programming/programCycles/assignmentService';
import type { CreateProgramInput, UpdateProgramInput, SetProgramCyclesInput, ProgramListQuery } from '../validation/programSchemas';

export const handleGetProgramList = async (req: Request, res: Response) => {
  const query = req.query as unknown as ProgramListQuery;
  res.json(await getProgramList((req as AuthRequest).user!, query));
};

export const handleCreateProgram = async (req: Request, res: Response) => {
  res.status(201).json(await createProgram(req.body as CreateProgramInput, (req as AuthRequest).user!));
};

export const handleUpdateProgram = async (req: Request, res: Response) => {
  res.json(await updateProgram(
    req.params.programId,
    req.body as UpdateProgramInput,
    (req as AuthRequest).user!,
  ));
};

export const handleSetProgramCycles = async (req: Request, res: Response) => {
  const { cycleIds } = req.body as SetProgramCyclesInput;
  res.json(await setProgramCycles(req.params.programId, cycleIds, (req as AuthRequest).user!));
};
