import { Request, Response } from 'express';
import type { AuthRequest } from '../middleware/authMiddleware';
import { setProgram } from '../services/programService';
import { getProgramList } from '../services/programming/programs/programListService';
import { setProgramCycles } from '../services/programming/programCycles/assignmentService';
import type { ProgramListQuery, SetProgramCyclesInput, SetProgramInput } from '../validation/programSchemas';

export const handleGetProgramList = async (req: Request, res: Response) => {
  const query = req.query as unknown as ProgramListQuery;
  res.json(await getProgramList((req as AuthRequest).user!, query));
};

/**
 * Creates a program on POST or replaces the supplied ID on PUT; unknown IDs are 404.
 * @example handleSetProgram(req, res) // 201 on create, 200 on update
 */
export const handleSetProgram = async (req: Request, res: Response) => {
  const { programId } = req.params;
  res.status(programId ? 200 : 201).json(await setProgram(req.body as SetProgramInput, (req as AuthRequest).user!, programId));
};

export const handleSetProgramCycles = async (req: Request, res: Response) => {
  const { cycleIds } = req.body as SetProgramCyclesInput;
  res.json(await setProgramCycles(req.params.programId, cycleIds, (req as AuthRequest).user!));
};
