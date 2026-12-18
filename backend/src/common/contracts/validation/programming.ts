import { z } from 'zod';

/** Fixed values stored by program_sessions.session_type and accepted by session APIs. */
export const sessionTypeSchema = z.enum(['Regular', 'Guest Speaker', 'Field Trip'], { error: 'Select a session type' });
export type SessionType = z.infer<typeof sessionTypeSchema>;

/** Attendance marks recorded for a youth at a session. */
export const attendanceStatusSchema = z.enum(['present', 'absent', 'late', 'excused']);
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;
