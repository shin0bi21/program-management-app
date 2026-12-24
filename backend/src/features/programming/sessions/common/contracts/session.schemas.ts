import { z } from 'zod';
import { sessionTypeSchema } from '../../../../../common/contracts/validation/programming.ts';
import { calendarDateSchema, clockTimeSchema } from '../../../../../common/contracts/validation/dateRange.ts';
import { commaSeparated } from '../../../../../common/contracts/validation/queryParams.ts';
import { optionSchema } from '../../../../../common/referenceData/contracts/referenceData.schemas.ts';
import { programSchema } from '../../../programs/common/contracts/program.schemas.ts';
import { programCycleAssignmentSchema } from '../../../programs/common/contracts/programCycle.schemas.ts';

const dateSchema = calendarDateSchema();

export const sessionStatusSchema = z.enum(['upcoming', 'completed', 'cancelled']);

/** Session details shared by table, calendar, and save responses. */
export const sessionSchema = z.object({
  id: z.string(),
  cycleId: z.string().nullable(),
  title: z.string(),
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  sessionType: sessionTypeSchema,
  cancelledAt: z.string().nullable(),
  description: z.string().nullable(),
  cycle: z.string().nullable(),
  programId: z.string(),
  program: z.string(),
  enrollmentRequired: z.boolean(),
  status: sessionStatusSchema,
  statusLabel: z.string(),
});

/** A youth linked to a session note or attachment. */
export const sessionLinkedYouthSchema = z.object({
  youthId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
});

export const sessionReferenceDataSchema = {
  response: {
    200: z.object({
      programs: z.array(programSchema.extend({ nextSessionDate: z.string().nullable() })),
      sessionTypes: z.array(optionSchema(sessionTypeSchema)),
      statuses: z.array(optionSchema(sessionStatusSchema)),
    }),
  },
};

const sessionFields = z.strictObject({
  sessionType: sessionTypeSchema,
  title: z.string().trim().min(1, 'Title is required').max(160),
  date: dateSchema,
  startTime: clockTimeSchema,
  endTime: clockTimeSchema,
  description: z.string().trim().max(5000).nullable().optional(),
});

const sessionId = z.string().uuid('Invalid session ID');
export const sessionParamsSchema = {
  params: z.object({ sessionId }),
};

const sessionTimeOrder = {
  check: (data: { startTime?: string; endTime?: string }) => !data.startTime || !data.endTime || data.endTime > data.startTime,
  issue: { message: 'End time must be after start time', path: ['endTime'] },
};

const createSessionBody = sessionFields.partial({ date: true, startTime: true, endTime: true })
  .extend({ programId: z.string().min(1, 'Select a program').uuid('Invalid program ID') })
  .refine(sessionTimeOrder.check, sessionTimeOrder.issue);

const setSessionBody = sessionFields
  .refine(sessionTimeOrder.check, sessionTimeOrder.issue);

const patchSessionBody = sessionFields.partial()
  .refine(
    input => Object.keys(input).length > 0,
    { message: 'Include at least one change in the edit request.' },
  )
  .refine(sessionTimeOrder.check, sessionTimeOrder.issue);

export const createSessionSchema = { body: createSessionBody, response: { 201: sessionSchema } };
export const setSessionSchema = {
  ...sessionParamsSchema,
  body: setSessionBody,
  patchBody: patchSessionBody,
  response: { 200: sessionSchema },
};

export const sessionFiltersSchema = z.object({
  programIds: commaSeparated(z.string().uuid('Invalid program ID'), 20),
  cycleIds: commaSeparated(z.string().uuid('Invalid cycle ID'), 20),
  sessionTypes: commaSeparated(sessionTypeSchema, 20),
  statuses: commaSeparated(sessionStatusSchema, 20),
  search: z.string().trim().max(120).optional().default(''),
});

export const deleteSessionSchema = {
  params: z.object({ sessionId }),
  // Cycle rows are left out when the user cannot read programs.
  response: {
    200: z.object({
      id: z.string(),
      updatedProgramCycles: z.array(programCycleAssignmentSchema).optional(),
    }),
  },
};

export type Session = z.infer<typeof sessionSchema>;
export type SessionFilters = z.infer<typeof sessionFiltersSchema>;
export type SessionReferenceData = z.infer<typeof sessionReferenceDataSchema.response[200]>;
export type DeleteSessionResult = z.infer<typeof deleteSessionSchema.response[200]>;
export type CreateSessionInput = z.infer<typeof createSessionBody>;
export type SetSessionInput = z.infer<typeof setSessionBody>;

export const SESSION_TYPE_OPTIONS = [
  { id: 'Field Trip', name: 'Field Trip' },
  { id: 'Guest Speaker', name: 'Guest Speaker' },
  { id: 'Regular', name: 'Regular' },
] satisfies SessionReferenceData['sessionTypes'];

export const SESSION_STATUS_OPTIONS = [
  { id: 'upcoming', name: 'Upcoming' },
  { id: 'completed', name: 'Completed' },
  { id: 'cancelled', name: 'Cancelled' },
] satisfies SessionReferenceData['statuses'];
