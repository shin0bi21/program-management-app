import { useMemo } from 'react';

import { getCycleDateRange } from '../../../../../common/features/programming/cycles/cycleDateRange';
import { SESSION_TYPES, type Session } from '../../../../../common/features/programming/sessions/types';
import type { DateRange } from '../../../../../common/utils/dateRange';
import useAccountPreferences from '../../../../../common/features/Preferences/account/useAccountPreferences';
import useViewPreference from '../../../../../common/features/Preferences/device/view/useViewPreference';
import { cycleFilter, programFilter } from '../../../../../common/features/referenceData/filters';
import {
  preferenceIds,
  preferenceOptions,
  type PagePreferences,
} from '../../../../../common/features/Preferences/preferences';
import type { PageView } from '../../../../../common/components/PageContainer/PageContainer.types';
import type { SessionFilters, SessionStatusFilter } from '../../types';
import type { SessionReferences } from '../data/useSessionReferenceData';

export interface SavedSessionPreferences {
  search: string;
  filters: Omit<SessionFilters, 'search'>;
}

export interface SessionPreferences extends PagePreferences<SessionFilters> {
  dateRange: DateRange | undefined;
  view: PageView;
  setView: (view: PageView) => void;
}

/**
 * Restores session controls and supplies applied filters with cycle-derived date bounds.
 * @param references - Reference choices and availability from the Sessions reference data hook.
 * @example Submitting search.apply('workshop') saves the applied session search.
 */
export default function useSessionPreferences(
  references: SessionReferences,
): SessionPreferences {
  const { sessionData, cycleData } = references;
  const programs = sessionData.data?.programs;
  const sessionTypes = sessionData.data?.sessionTypes;
  const loadingDependencies = sessionData.isLoading || cycleData.isLoading;

  // Unavailable choices preserve saved selections; confirmed empty choices clear them.
  const availableProgramIds = !loadingDependencies && !sessionData.error
    ? (programs ?? []).map(program => program.id)
    : undefined;
  const availableCycleIds = !loadingDependencies && !cycleData.error
    ? (cycleData.data ?? []).map(cycle => cycle.id)
    : undefined;
  const availableSessionTypes = !loadingDependencies && !sessionData.error
    ? (sessionTypes ?? []).map(type => type.id)
    : null;

  const { view, setView } = useViewPreference('session-filters', 'calendar');
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'session-filters',
    waiting: loadingDependencies,
    filters: {
      programIds: preferenceIds(availableProgramIds),
      cycleIds: preferenceIds(availableCycleIds),
      sessionTypes: preferenceOptions<Session['sessionType']>(SESSION_TYPES, [], availableSessionTypes),
      statuses: preferenceOptions<SessionStatusFilter>(['upcoming', 'completed']),
    },
  });

  const filterDefinitions = useMemo(() => [
    programFilter(programs),
    cycleFilter(cycleData.data),
    { id: 'sessionTypes' as const, label: 'Type', options: (sessionTypes ?? []).map(({ id, name }) => ({ id, label: name })) },
    { id: 'statuses' as const, label: 'Status', options: [{ id: 'upcoming', label: 'Upcoming' }, { id: 'completed', label: 'Completed' }] },
  ], [cycleData.data, programs, sessionTypes]);

  const appliedFilters = useMemo<SessionFilters>(
    () => ({ search: preferences.search, ...preferences.filters }),
    [preferences.filters, preferences.search],
  );
  const dateRange = useMemo(
    () => getCycleDateRange(cycleData.data ?? [], preferences.filters.cycleIds),
    [cycleData.data, preferences.filters.cycleIds],
  );

  return {
    ready,
    error,
    appliedFilters,
    dateRange,
    view,
    setView,
    search: {
      appliedValue: preferences.search,
      apply: search => applyPreferences({ search }),
    },
    filters: {
      values: preferences.filters,
      definitions: filterDefinitions,
      apply: filters => applyPreferences({ filters }),
    },
  };
}
