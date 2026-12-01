import { useMemo } from 'react';

import { getCycleDateRange } from '../../../../../common/features/programming/cycles/cycleDateRange';
import { SESSION_TYPES, type Session } from '../../../../../common/features/programming/sessions/types';
import type { DateRange } from '../../../../../common/utils/dateRange';
import usePreferences from '../../../../../common/features/Preferences/hooks/usePreferences';
import useTableLayout from '../../../../../common/features/Preferences/hooks/useTableLayout';
import {
  normalizePreferences,
  preferenceIds,
  preferenceOption,
  preferenceOptions,
  preferenceSorting,
  preferenceText,
} from '../../../../../common/features/Preferences/preferences';
import type { PageFilterPreferences, PageSearchPreferences } from '../../../../../common/components/PageContainer/PageContainer.types';
import type { ListSort } from '../../../../../common/components/Table/Table.types';
import type { SessionFilters, SessionSortKey, SessionStatusFilter } from '../../types';
import type { SessionReferences } from '../data/useSessionReferenceData';

type SessionView = 'calendar' | 'table';

export interface SavedSessionPreferences {
  filters: SessionFilters;
  view: SessionView;
  sorting: ListSort<SessionSortKey>;
}

export interface SessionPreferences {
  ready: boolean;
  error: string | null;
  appliedFilters: SessionFilters;
  dateRange: DateRange | undefined;
  view: SessionView;
  setView: (view: SessionView) => void;
  search: PageSearchPreferences;
  filters: PageFilterPreferences<Omit<SessionFilters, 'search'>>;
  table: ReturnType<typeof useTableLayout> & {
    sorting: ListSort<SessionSortKey>;
    setSorting: (sorting: ListSort<SessionSortKey>) => void;
  };
}

const DEFAULT_SORTING: ListSort<SessionSortKey> = { key: 'date', direction: 'desc' };

/**
 * Restores session controls and supplies applied filters with cycle-derived date bounds.
 * @param references - Reference choices and availability from the Sessions reference data hook.
 * @param tableKeys - Supported sort and layout columns.
 * @example Submitting search.apply('workshop') saves the applied session search.
 */
export default function useSessionPreferences(
  references: SessionReferences,
  tableKeys: readonly SessionSortKey[],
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

  // Saved controls.
  const { preferences, applyPreferences, ready, error } = usePreferences<SavedSessionPreferences>({
    key: 'session-filters',
    waiting: loadingDependencies,
    fields: {
      filters: value => normalizePreferences<SessionFilters>({
        search: preferenceText(),
        programIds: preferenceIds(availableProgramIds),
        cycleIds: preferenceIds(availableCycleIds),
        sessionTypes: preferenceOptions<Session['sessionType']>(SESSION_TYPES, [], availableSessionTypes),
        statuses: preferenceOptions<SessionStatusFilter>(['upcoming', 'completed']),
      }, value),
      view: preferenceOption(['calendar', 'table'] as const, 'calendar'),
      sorting: preferenceSorting(tableKeys, DEFAULT_SORTING),
    },
  });

  // Filter controls and applied query inputs.
  const filterDefinitions = useMemo(() => [
    {
      id: 'programIds' as const,
      label: 'Program',
      options: (programs ?? []).map(({ id, title }) => ({ id, label: title })),
    },
    {
      id: 'cycleIds' as const,
      label: 'Cycle',
      options: (cycleData.data ?? []).map(({ id, title }) => ({ id, label: title })),
    },
    {
      id: 'sessionTypes' as const,
      label: 'Type',
      options: (sessionTypes ?? []).map(({ id, name }) => ({ id, label: name })),
    },
    {
      id: 'statuses' as const,
      label: 'Status',
      options: [{ id: 'upcoming', label: 'Upcoming' }, { id: 'completed', label: 'Completed' }],
    },
  ], [cycleData.data, programs, sessionTypes]);

  const appliedFilters = preferences.filters;
  const { search: appliedSearch, ...filterValues } = appliedFilters;
  const dateRange = useMemo(
    () => getCycleDateRange(cycleData.data ?? [], appliedFilters.cycleIds),
    [cycleData.data, appliedFilters.cycleIds],
  );

  /**
   * Applies the supplied filter fields using the latest saved-control values.
   * @example applyFilters({ cycleIds: [] }) // clears cycle choices and preserves search
   */
  const applyFilters = (patch: Partial<SessionFilters>): void => {
    applyPreferences(current => ({ filters: { ...current.filters, ...patch } }));
  };

  // View, search, and table controls.
  const setView = (view: SessionView) => {
    applyPreferences({ view });
  };
  const search = {
    appliedValue: appliedSearch,
    apply: (value: string) => applyFilters({ search: value }),
  };
  const layout = useTableLayout({ key: 'session-filters', tableKeys });
  const setSorting = (sorting: ListSort<SessionSortKey>) => {
    applyPreferences({ sorting });
  };

  const table = {
    sorting: preferences.sorting,
    setSorting,
    columnWidths: layout.columnWidths,
    setColumnWidths: layout.setColumnWidths,
    hiddenColumns: layout.hiddenColumns,
    setHiddenColumns: layout.setHiddenColumns,
  };

  return {
    ready,
    error,
    appliedFilters,
    dateRange,
    view: preferences.view,
    setView,
    search,
    filters: { values: filterValues, definitions: filterDefinitions, apply: applyFilters },
    table,
  };
}
