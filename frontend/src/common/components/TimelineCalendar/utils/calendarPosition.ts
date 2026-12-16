import { isDateKey } from '../../../utils/date';

/**
 * Restores the saved visible date and scroll offset, removing a malformed stored value.
 * @param storageKey - localStorage key for this calendar; omit to always start at fallbackDate.
 * @param fallbackDate - Date key used when nothing valid is saved.
 * @example loadCalendarPosition('tasks-calendar', '2026-08-19') // { date: '2026-08-19', offset: 0 } when nothing is saved
 */
export function loadCalendarPosition(storageKey: string | undefined, fallbackDate: string) {
  if (!storageKey) return { date: fallbackDate, offset: 0 };

  const stored = localStorage.getItem(storageKey);

  if (!stored) return { date: fallbackDate, offset: 0 };

  let parsed: unknown;

  try {
    parsed = JSON.parse(stored);
  } catch {
    parsed = null;
  }

  const candidate = parsed as { date?: unknown; offset?: unknown } | null;
  const date = isDateKey(candidate?.date) ? candidate.date : null;

  if (!date || typeof candidate?.offset !== 'number' || !Number.isFinite(candidate.offset) || candidate.offset < 0) {
    localStorage.removeItem(storageKey);
    return { date: fallbackDate, offset: 0 };
  }

  return { date, offset: candidate.offset };
}

/**
 * Persists the visible date key and offset when storage is configured.
 * @param storageKey - localStorage key for this calendar; omit to skip saving.
 * @param dateKey - Valid date key of the first visible period.
 * @param offset - Nonnegative pixel offset into that period.
 * @example saveCalendarPosition('tasks-calendar', '2026-08-19', 37)
 */
export function saveCalendarPosition(
  storageKey: string | undefined,
  dateKey: string,
  offset: number,
) {
  if (storageKey) localStorage.setItem(storageKey, JSON.stringify({ date: dateKey, offset }));
}
