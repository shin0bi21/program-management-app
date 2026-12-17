import type {
  DiscoverySource,
  LeadOrigin,
  LeadStatus,
  LeadSubmitterRole,
} from '../../../../backend/src/contracts/outreach/leads/lead.schemas';
import type { ContactRelationship } from '../../../../backend/src/contracts/common/validation/contact';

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
  createdBy: string | null;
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
