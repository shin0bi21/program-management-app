import { Router } from 'express';
import { handleGetProgramList, handleSetProgram, handleSetProgramCycles } from '../controllers/programController';
import { handleGetProgramCycles, handleGetProgramRosterYouth, handleGetProgramCycleAttendance, handleGetAttendanceReportPdf } from '../controllers/programCycleController';
import { handleSetProgramRoster } from '../controllers/enrollmentController';
import { authenticateToken, requirePermission } from '../middleware/authMiddleware';
import { generalLimiter } from '../middleware/rateLimiter';
import { asyncHandler, validateRequest } from '../middleware/routeMiddleware';
import { programListQuerySchema, programParamsSchema, setProgramCyclesSchema, setProgramSchema } from '../validation/programSchemas';
import { programCycleQuerySchema, programRosterSchema, programCycleAttendanceSchema, attendanceReportSchema, setProgramRosterSchema } from '../validation/programmingSchemas';

const router = Router();

router.get('/list', authenticateToken, requirePermission('read:programs'), generalLimiter, validateRequest(programListQuerySchema), asyncHandler(handleGetProgramList));
router.get('/cycle-assignments', authenticateToken, requirePermission('read:programs'), generalLimiter, validateRequest(programCycleQuerySchema), asyncHandler(handleGetProgramCycles));
router.post('/', authenticateToken, requirePermission('write:programs'), generalLimiter, validateRequest(setProgramSchema), asyncHandler(handleSetProgram));
router.put('/:programId', authenticateToken, requirePermission('write:programs'), generalLimiter, validateRequest(programParamsSchema), validateRequest(setProgramSchema), asyncHandler(handleSetProgram));

router.put('/:programId/cycles', authenticateToken, requirePermission('write:programs'), generalLimiter, validateRequest(setProgramCyclesSchema), asyncHandler(handleSetProgramCycles));
router.get('/:programId/cycles/:cycleId/roster', authenticateToken, requirePermission('read:programs', 'read:youth_profiles'), generalLimiter, validateRequest(programRosterSchema), asyncHandler(handleGetProgramRosterYouth));
router.put('/:programId/cycles/:cycleId/roster', authenticateToken, requirePermission('write:enrollments'), generalLimiter, validateRequest(setProgramRosterSchema), asyncHandler(handleSetProgramRoster));
router.get('/:programId/cycles/:cycleId/attendance', authenticateToken, requirePermission('read:programs', 'read:attendance', 'read:sessions'), generalLimiter, validateRequest(programCycleAttendanceSchema), asyncHandler(handleGetProgramCycleAttendance));
router.post('/:programId/cycles/:cycleId/reports/youth.pdf', authenticateToken, requirePermission('read:programs', 'read:attendance', 'read:sessions'), generalLimiter, validateRequest(attendanceReportSchema), asyncHandler(handleGetAttendanceReportPdf));

export default router;
