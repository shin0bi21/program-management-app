import type { SessionNoteCategory } from '../types';

const sessionNoteCategoryLabels: Record<SessionNoteCategory, string> = {
  general: 'General',
  attendance: 'Attendance',
  behaviour: 'Behaviour',
  achievement: 'Achievement',
};
const sessionNoteCategories: SessionNoteCategory[] = [
  'general',
  'attendance',
  'behaviour',
  'achievement',
];

export const sessionNoteCategoryOptions: Array<{
  id: SessionNoteCategory;
  name: string;
}> = sessionNoteCategories.map(value => ({
  id: value,
  name: sessionNoteCategoryLabels[value],
}));

/**
 * Returns the human-readable label for a session note category.
 * @param category - Stored session note category identifier.
 * @example getSessionNoteCategoryLabel('achievement') // 'Achievement'
 */
export function getSessionNoteCategoryLabel(category: SessionNoteCategory): string {
  return sessionNoteCategoryLabels[category];
}
