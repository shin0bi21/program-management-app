import type { YouthProfileNoteCategory } from '../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';

export const YOUTH_PROFILE_NOTE_CATEGORY_LABELS: Record<YouthProfileNoteCategory, string> = {
  general: 'General',
  health: 'Health',
  preference: 'Preference',
};
