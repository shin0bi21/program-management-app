import { sessionNoteCategorySchema, type SessionNoteCategory } from '../../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';

interface SessionNoteCategoryOption {
  id: SessionNoteCategory;
  name: string;
}

const sessionNoteCategoryLabels: Record<SessionNoteCategory, string> = {
  general: 'General',
  attendance: 'Attendance',
  behaviour: 'Behaviour',
  achievement: 'Achievement',
};

export const sessionNoteCategoryOptions: SessionNoteCategoryOption[] = sessionNoteCategorySchema.options.map(value => ({
  id: value,
  name: sessionNoteCategoryLabels[value],
}));

/**
 * Returns the human-readable label for a session note category.
 * @param category - Stored session note category identifier.
 * @example getSessionNoteCategoryLabel('achievement') // 'Achievement'
 */
export function getSessionNoteCategoryLabel(category: SessionNoteCategory) {
  return sessionNoteCategoryLabels[category];
}
