import type { Request, Response } from 'express';
import type { AuthRequest } from '../middleware/authMiddleware';

import { setProgramRoster } from '../services/programming/programCycles/programRosterMutationService';
import type { SetProgramRosterInput } from '../validation/programmingSchemas';

/**
 * Reads the user established by authentication middleware.
 * @param req - Request after authenticateToken has run.
 * @example user(req).userId // authenticated account ID
 */
const user = (req: Request) => (req as AuthRequest).user!;

/**
 * Saves the submitted roster selection and returns authoritative assignment changes.
 * @param req - Authenticated request with validated assignment IDs and selected youth IDs.
 * @param res - Response receiving the committed roster changes.
 * @example A body of { youthIds: [] } withdraws all current members.
 */
export const handleSetProgramRoster = async (req: Request, res: Response) => {
  res.json(await setProgramRoster(req.params.programId, req.params.cycleId, req.body as SetProgramRosterInput, user(req)));
};
