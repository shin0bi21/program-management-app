import { z } from 'zod';

/** Fixed values stored by program_sessions.session_type and accepted by session APIs. */
export const sessionTypeSchema = z.enum(['Regular', 'Guest Speaker', 'Field Trip'], { error: 'Select a session type' });
