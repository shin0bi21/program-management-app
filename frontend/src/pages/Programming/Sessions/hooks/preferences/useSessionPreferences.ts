import { useMemo } from 'react';

import { getCycleDateRange } from '../../../../../common/utils/cycleDateRange';
import useAccountPreferences from '../../../../../common/features/Preferences/account/hooks/useAccountPreferences/useAccountPreferences';
import useDevicePreferences from '../../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';
import { sessionSortKeySchema } from '../../../../../../../backend/src/features/programming/sessions/table/contracts/sessionTable.schemas';
import { cycleFilter, programFilter } from '../../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../../common/features/Preferences/preferences.utils';
import { sessionStatusSchema, type SessionFilters, type SessionReferenceData } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { sessionTypeSchema } from '../../../../../../../backend/src/common/contracts/validation/programming';
import type { ReferenceDataQuery } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';

export interface SavedSessionPreferences {
  search: string;
  filters: Omit<SessionFilters, 'search'>;
}

interface SessionReferences {
  sessionData: ReferenceDataQuery<SessionReferenceData>;
  cycleData: ReferenceDataQuery<CycleReference[]>;
}

/**
 * Restores session controls and supplies applied filters with cycle-derived date bounds.
 * @param references - Reference choices and availability from the Sessions reference data hook.
 * @example Submitting search.apply('workshop') saves the applied session search.
 */
export default function useSessionPreferences(
  references: SessionReferences,
) {
  const { sessionData, cycleData } = references;
  const programs = sessionData.data?.programs;
  const sessionTypes = sessionData.data?.sessionTypes;
  const statuses = sessionData.data?.statuses;
  const loadingDependencies = sessionData.isLoading || cycleData.isLoading;

  // Unavailable choices preserve saved selections; confirmed empty choices clear them.
  const availableProgramIds = availableIds(programs, sessionData);
  const availableCycleIds = availableIds(cycleData.data, cycleData);
  const availableSessionTypes = availableIds(sessionTypes, sessionData);
  const availableStatuses = availableIds(statuses, sessionData);

  const { view, setView, table } = useDevicePreferences({
    key: 'session-preferences',
    sortKeys: sessionSortKeySchema.options,
    defaultSorting: [{ id: 'date', desc: true }],
    defaultView: 'calendar',
  });
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: 'session-preferences',
    waiting: loadingDependencies,
    filters: {
      programIds: preferenceList({ available: availableProgramIds }),
      cycleIds: preferenceList({ available: availableCycleIds }),
      sessionTypes: preferenceList({ allowed: sessionTypeSchema.options, available: availableSessionTypes }),
      statuses: preferenceList({ allowed: sessionStatusSchema.options, available: availableStatuses }),
    },
  });

  const filterDefinitions = useMemo(() => [
    programFilter(programs),
    cycleFilter(cycleData.data),
    { id: 'sessionTypes' as const, label: 'Type', options: (sessionTypes ?? []).map(({ id, name }) => ({ id, label: name })) },
    { id: 'statuses' as const, label: 'Status', options: (statuses ?? []).map(({ id, name }) => ({ id, label: name })) },
  ], [cycleData.data, programs, sessionTypes, statuses]);

  const appliedFilters = useMemo(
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
    table,
    appliedFilters,
    dateRange,
    view,
    setView,
    search: {
      appliedValue: preferences.search,
      apply: (search: string) => applyPreferences({ search }),
    },
    filters: {
      values: preferences.filters,
      definitions: filterDefinitions,
      apply: (filters: Partial<typeof preferences.filters>) => applyPreferences({ filters }),
    },
  };
}
