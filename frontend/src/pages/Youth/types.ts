import type { ContactRelationship } from '../../common/types/contact';
import type { UserStatus } from '../Settings/Users/types';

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
    status: UserStatus;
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

export const YOUTH_PROFILE_NOTE_CATEGORIES = ['general', 'health', 'preference'] as const;
export type YouthProfileNoteCategory = typeof YOUTH_PROFILE_NOTE_CATEGORIES[number];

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
  updatedAt: string;
  createdByName: string | null;
}

export interface YouthFilters {
  search: string;
  programIds: string[];
  cycleIds: string[];
  schoolIds: NonNullable<YouthProfile['schoolId']>[];
}

export const YOUTH_TABLE_KEYS = ['firstName', 'lastName', 'dateOfBirth', 'school', 'activeProgram'] as const;
export type YouthSortKey = typeof YOUTH_TABLE_KEYS[number];

/** Open youth editor: a new profile, a saved profile, or a saved profile's primary contact. */
export type YouthModalTarget =
  | { mode: 'add' }
  | { mode: 'edit'; youth: YouthProfile }
  | { mode: 'contact'; youth: YouthProfile };
