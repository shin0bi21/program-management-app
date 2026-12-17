import type { YouthProfileNoteCategory } from '../../../../backend/src/contracts/youth/youthProfileNote.schemas';
import type { ContactRelationship } from '../../../../backend/src/contracts/common/validation/contact';
import type { AccountStatus } from '../../../../backend/src/contracts/settings/accounts/account.schemas';

export interface YouthAddress {
  id: string;
  address: string;
}

export interface YouthContact {
  id: string;
  phoneNumber: string | null;
  type: ContactRelationship;
}

export interface YouthProfile {
  id: string;
  firstName: string;
  lastName: string;
  account: {
    email: string;
    status: AccountStatus;
  } | null;
  /** Calendar date in YYYY-MM-DD format, or null when unknown. */
  dateOfBirth: string | null;
  schoolId: string | null;
  schoolName: string | null;
  activeProgram: { programId: string; program: string } | null;
  createdAt: string;
  addresses: YouthAddress[] | null;
  contacts: YouthContact[] | null;
}

export const YOUTH_PROFILE_NOTE_CATEGORY_LABELS: Record<YouthProfileNoteCategory, string> = {
  general: 'General',
  health: 'Health',
  preference: 'Preference',
};

export interface YouthProfileNote {
  id: string;
  youthId: YouthProfile['id'];
  category: YouthProfileNoteCategory;
  details: string;
  createdAt: string;
  createdBy: string | null;
}

export interface YouthFilters {
  search: string;
  programIds: string[];
  cycleIds: string[];
  schoolIds: NonNullable<YouthProfile['schoolId']>[];
}

export const YOUTH_TABLE_KEYS = ['firstName', 'lastName', 'dateOfBirth', 'school', 'activeProgram'] as const;
export type YouthSortKey = typeof YOUTH_TABLE_KEYS[number];
