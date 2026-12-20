import { z } from 'zod';
import { cursorListFields, cursorPageSchema } from '../../../../common/contracts/validation/queryParams.ts';
import { dateOfBirthSchema } from '../../../../common/contracts/validation/dateOfBirth.ts';
import { contactRelationshipSchema, phoneNumberSchema } from '../../../../common/contracts/validation/contact.ts';
import { youthProfileNoteCategorySchema } from '../../../youth/contracts/youthProfileNote.schemas.ts';
import { programCycleAssignmentSchema } from '../../../programming/programs/common/contracts/programCycle.schemas.ts';

export const leadStatusSchema = z.enum([
  'new',
  'contacted',
  'eligible',
  'ineligible',
  'deferred',
  'closed',
  'signed_up',
]);
export const editableLeadStatusSchema = leadStatusSchema.exclude(['new', 'signed_up']);
export const leadOriginSchema = z.enum(['external', 'internal']);
export const leadSubmitterRoleSchema = z.enum(['youth', 'parent', 'guardian', 'staff']);
export const externalLeadSubmitterRoleSchema = leadSubmitterRoleSchema.exclude(['staff'], { error: 'Submitter is required' });
export const discoverySourceSchema = z.enum(['online', 'friend_family', 'school', 'community_outreach', 'other'], {
  error: 'Discovery source is required',
});

const commaSeparatedStatuses = z.preprocess(value => {
  if (value === undefined) return [];
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap(item => typeof item === 'string' ? item.split(',') : item);
}, z.array(leadStatusSchema).max(10));

const commaSeparatedProgramIds = z.preprocess(value => {
  if (value === undefined) return [];
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap(item => typeof item === 'string' ? item.split(',') : item);
}, z.array(z.string().uuid('Invalid program ID')).max(20));

const commaSeparatedOrigins = z.preprocess(value => {
  if (value === undefined) return [];
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap(item => typeof item === 'string' ? item.split(',') : item);
}, z.array(leadOriginSchema).max(2));

const commaSeparatedSubmitterRoles = z.preprocess(value => {
  if (value === undefined) return [];
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap(item => typeof item === 'string' ? item.split(',') : item);
}, z.array(leadSubmitterRoleSchema).max(4));

/** A lead with the youth's current age and the first age-eligible enrollment program, if any. */
const leadSchema = z.object({
  id: z.string(),
  youthFirstName: z.string(),
  youthLastName: z.string(),
  submittedByRole: leadSubmitterRoleSchema,
  school: z.string(),
  status: leadStatusSchema,
  statusUpdatedAt: z.string(),
  dateOfBirth: z.string().nullable(),
  contactPhoneNumber: z.string(),
  contactRelationship: contactRelationshipSchema,
  discoverySource: discoverySourceSchema,
  notes: z.string().nullable(),
  origin: leadOriginSchema,
  convertedYouthId: z.string().nullable(),
  createdAt: z.string(),
  age: z.number().nullable(),
  recommendedProgramId: z.string().nullable(),
  recommendedProgram: z.string().nullable(),
});

export const leadSortKeySchema = z.enum(['firstName', 'lastName', 'school', 'program', 'status', 'created']);

const leadFiltersSchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  statuses: commaSeparatedStatuses,
  programIds: commaSeparatedProgramIds,
  origins: commaSeparatedOrigins,
  submitterRoles: commaSeparatedSubmitterRoles,
});

export const leadQuerySchema = {
  querystring: leadFiltersSchema.extend(cursorListFields(leadSortKeySchema.options, 'created', 'desc')),
  response: { 200: cursorPageSchema(leadSchema) },
};

/** Lead intake fields shared by staff entry and the public signup form. */
export const leadDataSchema = z.object({
  youthFirstName: z.string().trim().min(1, 'Youth first name is required').max(120, 'Youth first name is too long'),
  youthLastName: z.string().trim().min(1, 'Youth last name is required').max(120, 'Youth last name is too long'),
  dateOfBirth: dateOfBirthSchema,
  school: z.string().trim().min(1, 'School is required').max(255, 'School is too long'),
  contactPhoneNumber: phoneNumberSchema,
  contactRelationship: contactRelationshipSchema,
  discoverySource: discoverySourceSchema,
  notes: z.string().trim().max(500, 'Intake information must be 500 characters or fewer').nullable().optional()
    .transform(notes => notes || null),
}).strict();

export const setLeadSchema = {
  body: leadDataSchema,
  response: { 200: leadSchema, 201: leadSchema },
};

export const signUpLeadSchema = {
  params: z.object({ id: z.string().uuid('Invalid lead ID') }),
  body: z.object({
    programId: z.string().uuid('Invalid program ID').nullable().optional(),
    cycleId: z.string().uuid('Invalid cycle ID').nullable().optional(),
    dateOfBirth: dateOfBirthSchema.optional(),
    noteCategory: youthProfileNoteCategorySchema.optional().default('general'),
  }).strict().refine(data => Boolean(data.programId) === Boolean(data.cycleId), {
    message: 'Select both a program and a cycle',
    path: ['cycleId'],
  }),
  response: {
    201: z.object({ lead: leadSchema, updatedProgramCycle: programCycleAssignmentSchema.optional() }),
  },
};

export const leadParamsSchema = {
  params: z.object({ id: z.string().uuid('Invalid lead ID') }),
};

export const setLeadStatusSchema = {
  body: z.object({
    status: editableLeadStatusSchema,
  }).strict(),
  response: { 200: leadSchema },
};

export type LeadStatus = z.infer<typeof leadStatusSchema>;
export type EditableLeadStatus = z.infer<typeof editableLeadStatusSchema>;
export type LeadOrigin = z.infer<typeof leadOriginSchema>;
export type LeadSubmitterRole = z.infer<typeof leadSubmitterRoleSchema>;
export type DiscoverySource = z.infer<typeof discoverySourceSchema>;
export type SetLeadInput = z.infer<typeof setLeadSchema.body>;
export type SetLeadStatusInput = z.infer<typeof setLeadStatusSchema.body>;
export type SignUpLeadInput = z.infer<typeof signUpLeadSchema.body>;
export type LeadQuery = z.infer<typeof leadQuerySchema.querystring>;
export type Lead = z.infer<typeof leadSchema>;
export type LeadFilters = z.infer<typeof leadFiltersSchema>;
export type LeadSortKey = z.infer<typeof leadSortKeySchema>;
export type SignUpLeadResult = z.infer<typeof signUpLeadSchema.response[201]>;
