import { Router } from 'express';
import { handleGetSessionList, handleGetSessionReferenceData, handleGetSessionRoster, handleSetSessionAttendance, handleGetSessionNotes, handleCreateSessionNote, handleUpdateSessionNote, handleUnlinkSessionNoteYouth, handleDeleteSessionNote, handleGetSessionAttachments, handleCreateSessionAttachment, handleGetSessionAttachmentFile, handleUpdateSessionAttachment, handleDeleteSessionAttachment, handleSetSession, handleDeleteSession } from '../controllers/sessionController';
import { authenticateToken, requirePermission } from '../middleware/authMiddleware';
import { generalLimiter } from '../middleware/rateLimiter';
import { asyncHandler, validateRequest } from '../middleware/routeMiddleware';
import { sessionListQuerySchema, saveAttendanceSchema, sessionNotesSchema, createSessionNoteSchema, updateSessionNoteSchema, unlinkSessionNoteYouthSchema, deleteSessionNoteSchema, sessionAttachmentsSchema, createSessionAttachmentSchema, sessionAttachmentParamsSchema, updateSessionAttachmentSchema, createSessionSchema, editSessionSchema, deleteSessionSchema } from '../validation/programmingSchemas';
import { uploadFile } from '../middleware/fileUpload';

const router = Router();

router.get('/sessions', authenticateToken, requirePermission('read:sessions'), generalLimiter, validateRequest(sessionListQuerySchema), asyncHandler(handleGetSessionList));
router.get('/sessions/reference-data', authenticateToken, requirePermission('read:sessions'), generalLimiter, asyncHandler(handleGetSessionReferenceData));
router.post('/sessions', authenticateToken, requirePermission('write:sessions'), generalLimiter, validateRequest(createSessionSchema), asyncHandler(handleSetSession));
router.patch('/sessions/:sessionId', authenticateToken, requirePermission('write:sessions'), generalLimiter, validateRequest(editSessionSchema), asyncHandler(handleSetSession));
router.get('/sessions/:sessionId/roster', authenticateToken, requirePermission('read:attendance'), generalLimiter, asyncHandler(handleGetSessionRoster));
router.put('/sessions/:sessionId/attendance', authenticateToken, requirePermission('write:attendance'), generalLimiter, validateRequest(saveAttendanceSchema), asyncHandler(handleSetSessionAttendance));
router.get('/sessions/:sessionId/notes', authenticateToken, requirePermission('read:sessions'), generalLimiter, validateRequest(sessionNotesSchema), asyncHandler(handleGetSessionNotes));
router.post('/sessions/:sessionId/notes', authenticateToken, requirePermission('write:sessions'), generalLimiter, validateRequest(createSessionNoteSchema), asyncHandler(handleCreateSessionNote));
router.put('/sessions/:sessionId/notes/:noteId', authenticateToken, requirePermission('write:sessions'), generalLimiter, validateRequest(updateSessionNoteSchema), asyncHandler(handleUpdateSessionNote));
router.delete('/sessions/:sessionId/notes/:noteId/youth/:youthId', authenticateToken, requirePermission('write:sessions'), generalLimiter, validateRequest(unlinkSessionNoteYouthSchema), asyncHandler(handleUnlinkSessionNoteYouth));
router.delete('/sessions/:sessionId/notes/:noteId', authenticateToken, requirePermission('write:sessions'), generalLimiter, validateRequest(deleteSessionNoteSchema), asyncHandler(handleDeleteSessionNote));
router.get('/sessions/:sessionId/attachments', authenticateToken, requirePermission('read:sessions'), generalLimiter, validateRequest(sessionAttachmentsSchema), asyncHandler(handleGetSessionAttachments));
router.post('/sessions/:sessionId/attachments', authenticateToken, requirePermission('write:sessions'), generalLimiter, uploadFile, validateRequest(createSessionAttachmentSchema), asyncHandler(handleCreateSessionAttachment));
router.get('/sessions/:sessionId/attachments/:attachmentId/file', authenticateToken, requirePermission('read:sessions'), generalLimiter, validateRequest(sessionAttachmentParamsSchema), asyncHandler(handleGetSessionAttachmentFile));
router.put('/sessions/:sessionId/attachments/:attachmentId', authenticateToken, requirePermission('write:sessions'), generalLimiter, validateRequest(updateSessionAttachmentSchema), asyncHandler(handleUpdateSessionAttachment));
router.delete('/sessions/:sessionId/attachments/:attachmentId', authenticateToken, requirePermission('write:sessions'), generalLimiter, validateRequest(sessionAttachmentParamsSchema), asyncHandler(handleDeleteSessionAttachment));
router.delete('/sessions/:sessionId', authenticateToken, requirePermission('write:sessions'), generalLimiter, validateRequest(deleteSessionSchema), asyncHandler(handleDeleteSession));

export default router;
