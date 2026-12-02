import type { ConfirmAction } from '../../common/components/ConfirmModal/types';
import type { OutreachFormValues } from '../../common/features/OutreachForm/outreachFormSchema';
import type { ContactRelationship } from '../../common/types/contact';
import type { LeadEnrollmentTarget, SaveLeadInput } from './api/leads.api';

// Domain values and types.
export const LEAD_STATUSES = [
  'new',
  'contacted',
  'eligible',
  'ineligible',
  'deferred',
  'closed',
  'signed_up',
] as const;
export type LeadStatus = typeof LEAD_STATUSES[number];

export const EDITABLE_LEAD_STATUSES = [
  'contacted',
  'eligible',
  'ineligible',
  'deferred',
  'closed',
] as const;
export type EditableLeadStatus = typeof EDITABLE_LEAD_STATUSES[number];

export type LeadOrigin = 'external' | 'internal';

export const EXTERNAL_LEAD_SUBMITTER_ROLES = ['youth', 'parent', 'guardian'] as const;
export type ExternalLeadSubmitterRole = typeof EXTERNAL_LEAD_SUBMITTER_ROLES[number];
export type LeadSubmitterRole = ExternalLeadSubmitterRole | 'staff';

export type DiscoverySource = OutreachFormValues['discoverySource'];

export interface Lead {
  id: string;
  origin: LeadOrigin;
  submittedByRole: LeadSubmitterRole;
  convertedYouthId: string | null;
  youthFirstName: string;
  youthLastName: string;
  dateOfBirth: string | null;
  age: number | null;
  school: string;
  recommendedProgramId: string | null;
  recommendedProgram: string | null;
  contactPhoneNumber: string;
  contactRelationship: ContactRelationship;
  discoverySource: DiscoverySource;
  notes: string | null;
  status: LeadStatus;
  statusUpdatedAt: string;
  createdAt: string;
}

export interface LeadNote {
  id: string;
  leadId: string;
  category: 'follow_up';
  details: string;
  createdAt: string;
  updatedAt: string;
  createdByName: string | null;
}

// Applied controls and table contracts.
export type LeadPreferenceKey = 'outreach-external-leads-filters' | 'outreach-internal-leads-filters';

export interface LeadFilters {
  search: string;
  statuses: LeadStatus[];
  programIds: string[];
  origins: LeadOrigin[];
  submitterRoles: LeadSubmitterRole[];
}

export const LEAD_TABLE_KEYS = ['firstName', 'lastName', 'school', 'program', 'status', 'created'] as const;
export type LeadSortKey = typeof LEAD_TABLE_KEYS[number];

// Page state and actions.
export type LeadModalState =
  | { mode: 'add' }
  | { mode: 'edit'; lead: Lead }
  | null;

export interface LeadActions {
  add: () => void;
  edit: (lead: Lead) => void;
  delete: (lead: Lead) => void;
  signUp: (lead: Lead) => void;
  setStatus: (lead: Lead, status: EditableLeadStatus) => Promise<void>;
  leadModal: {
    target: LeadModalState;
    save: (input: SaveLeadInput) => Promise<void>;
    close: () => void;
  };
  signUpModal: {
    target: Lead | null;
    save: (enrollment: LeadEnrollmentTarget | null) => Promise<void>;
    close: () => void;
  };
  confirmation: {
    action: ConfirmAction | null;
    close: () => void;
  };
  actionError: string | null;
}
