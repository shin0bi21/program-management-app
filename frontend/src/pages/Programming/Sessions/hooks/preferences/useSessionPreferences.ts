import { useMemo } from 'react';

import { getCycleDateRange } from '../../../../../common/utils/cycleDateRange';
import useFilterPreferences from '../../../../../common/features/Preferences/account/filters/useFilterPreferences';
import useSearchPreference from '../../../../../common/features/Preferences/account/search/useSearchPreference';
import useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import useViewPreference from '../../../../../common/features/Preferences/device/view/useViewPreference';
import { sessionSortKeySchema } from '../../../../../../../backend/src/features/programming/sessions/table/contracts/sessionTable.schemas';
import { cycleFilter, programFilter } from '../../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../../common/features/Preferences/preferences.utils';
import { sessionStatusSchema, type SessionFilters, type SessionReferenceData } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { sessionTypeSchema } from '../../../../../../../backend/src/common/contracts/validation/programming';
import type { ReferenceDataQuery } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';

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

  const { view, setView } = useViewPreference('session-preferences', 'calendar');
  const table = useTablePreferences({
    key: 'session-preferences',
    sortKeys: sessionSortKeySchema.options,
    defaultSorting: [{ id: 'date', desc: true }],
  });
  const search = useSearchPreference('session-preferences');
  const filters = useFilterPreferences({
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
    () => ({ search: search.appliedValue, ...filters.values }),
    [filters.values, search.appliedValue],
  );
  const dateRange = useMemo(
    () => getCycleDateRange(cycleData.data ?? [], filters.values.cycleIds),
    [cycleData.data, filters.values.cycleIds],
  );

  return {
    ready: search.ready && filters.ready,
    error: search.error ?? filters.error,
    table,
    appliedFilters,
    dateRange,
    view,
    setView,
    search: {
      appliedValue: search.appliedValue,
      apply: search.apply,
    },
    filters: {
      values: filters.values,
      definitions: filterDefinitions,
      apply: filters.apply,
    },
  };
}
