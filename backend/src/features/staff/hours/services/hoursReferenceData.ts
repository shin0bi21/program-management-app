import type { HoursReferenceData } from '../../../../contracts/staff/hours/hours.schemas.ts';

export const HOURS_CATEGORY_OPTIONS = [
  { id: 'session', name: 'Session' },
  { id: 'planning_prep', name: 'Planning / Prep' },
  { id: 'meeting', name: 'Meeting' },
  { id: 'accounting', name: 'Accounting' },
  { id: 'marketing', name: 'Marketing' },
  { id: 'outreach', name: 'Outreach' },
  { id: 'maintenance', name: 'Maintenance' },
  { id: 'other', name: 'Other' },
] satisfies HoursReferenceData['categories'];

export const HOURS_ITEM_TYPE_OPTIONS = [
  { id: 'session', name: 'Session' },
  { id: 'regular', name: 'Regular' },
] satisfies HoursReferenceData['types'];
