import { useCallback } from 'react';
import type { PreferenceKey } from '../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import type { CalendarPosition } from '../../../../components/TimelineCalendar/types';
import { isDateKey } from '../../../../utils/date';
import { isPreferenceObject } from '../../preferences.utils';
import useDevicePreferences from '../useDevicePreferences';

/**
 * Owns a page's browser-local calendar scroll position, delegating persistence to useDevicePreferences.
 * @param key - Page preference key.
 * @returns The saved position, or null when none is saved, and a stable setter.
 * @example useCalendarPreference('task-preferences') // { position: { date: '2026-08-19', offset: 37 }, setPosition }
 */
export default function useCalendarPreference(key: PreferenceKey) {
  const { preferences, applyPreferences } = useDevicePreferences({
    scope: 'calendar',
    key,
    rules: { position: calendarPosition },
  });

  const setPosition = useCallback(
    (position: CalendarPosition) => applyPreferences({ position }),
    [applyPreferences],
  );

  return { position: preferences.position, setPosition };
}

/**
 * Keeps a saved position with a real date and a nonnegative offset; anything else means no position.
 * @example calendarPosition({ date: '2026-02-30', offset: 12 }) // null
 */
function calendarPosition(value: unknown): CalendarPosition | null {
  if (!isPreferenceObject(value)) return null;

  const { date, offset } = value;
  if (!isDateKey(date) || typeof offset !== 'number' || !Number.isFinite(offset) || offset < 0) return null;

  return { date, offset };
}
