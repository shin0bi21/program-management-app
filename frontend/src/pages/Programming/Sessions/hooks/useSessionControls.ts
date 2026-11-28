import { useMemo } from 'react';
import { getCycleDateRange } from '../../../../common/features/programming/cycles/cycleDateRange';
import type { PageFilterControls, PageSearchControls } from '../../../../common/components/PageContainer/PageContainer.types';
import usePreferences from '../../../../common/features/Preferences/hooks/usePreferences';
import useTableLayout from '../../../../common/features/Preferences/hooks/useTableLayout';
import {
  preferenceText,
  preferenceOption,
  preferenceOptions,
  preferenceIds,
  preferenceSorting,
} from '../../../../common/features/Preferences/preferences';
import type { SessionSortKey, SessionListFilters, SessionStatusFilter } from '../types';
import type { ListSort } from '../../../../common/components/Table/Table.types';
import type { SessionData } from './data/useSessionData';

type SessionView = 'calendar' | 'table';

export interface SavedSessionPreferences {
  search: string;
  view: SessionView;
  programIds: string[];
  cycleIds: string[];
  sessionTypes: string[];
  statuses: SessionStatusFilter[];
  sorting: ListSort<SessionSortKey>;
}

type SessionFilterValues = Pick<SavedSessionPreferences, 'programIds' | 'cycleIds' | 'sessionTypes' | 'statuses'>;

export interface SessionControls {
  ready: boolean;
  error: string | null;
  appliedFilters: SessionListFilters;
  view: SessionView;
  setView: (view: SessionView) => void;
  search: PageSearchControls;
  filters: PageFilterControls<SessionFilterValues>;
  table: ReturnType<typeof useTableLayout> & {
    sorting: ListSort<SessionSortKey>;
    setSorting: (sorting: ListSort<SessionSortKey>) => void;
  };
}

const DEFAULT_SORTING: ListSort<SessionSortKey> = { key: 'date', direction: 'desc' };

/**
 * Restores saved session controls and supplies applied request filters with derived cycle bounds.
 * @param role - Current authenticated role; null waits for auth settlement.
 * @param data - Reference choices and loading/error status from the session data hook.
 * @param tableKeys - Supported sorting and layout columns.
 * @example search.apply('workshop') saves search alongside the existing session filters.
 */
export function useSessionControls(
  role: string | null,
  data: SessionData,
  tableKeys: readonly SessionSortKey[],
): SessionControls {
  const {
    programs,
    sessionTypes: sessionTypeOptions,
    referencesLoading,
    referencesError,
    cycles,
    cyclesLoading,
    cyclesError,
  } = data;

  // Search and filters.
  const layout = useTableLayout({ key: 'session-filters', tableKeys });
  const { preferences, applyPreferences, ready, error } = usePreferences<SavedSessionPreferences>({
    key: 'session-filters',
    waiting: role === null || referencesLoading || cyclesLoading,
    fields: {
      search: preferenceText(),
      view: preferenceOption(['calendar', 'table'] as const, 'calendar'),
      programIds: preferenceIds(referencesLoading || referencesError ? undefined : programs.map(program => program.id)),
      cycleIds: preferenceIds(cyclesLoading || cyclesError ? undefined : cycles.map(cycle => cycle.id)),
      sessionTypes: preferenceIds(referencesLoading || referencesError ? undefined : sessionTypeOptions.map(type => type.id)),
      statuses: preferenceOptions<SessionStatusFilter>(['upcoming', 'completed']),
      sorting: preferenceSorting(tableKeys, DEFAULT_SORTING),
    },
  });
  const { search, view, programIds, cycleIds, sessionTypes, statuses, sorting } = preferences;
  const dateRange = useMemo(() => getCycleDateRange(cycles, cycleIds), [cycles, cycleIds]);

  const filterCategories = useMemo(() => [
    { id: 'programIds' as const, label: 'Program', options: programs.map(({ id, title }) => ({ id, label: title })) },
    { id: 'cycleIds' as const, label: 'Cycle', options: cycles.map(({ id, title }) => ({ id, label: title })) },
    { id: 'sessionTypes' as const, label: 'Type', options: sessionTypeOptions.map(({ id, name }) => ({ id, label: name })) },
    { id: 'statuses' as const, label: 'Status', options: [{ id: 'upcoming', label: 'Upcoming' }, { id: 'completed', label: 'Completed' }] },
  ], [cycles, programs, sessionTypeOptions]);

  const appliedFilters: SessionListFilters = {
    programIds,
    cycleIds,
    sessionTypes,
    statuses,
    dateRange,
    search,
  };

  const setView = (view: SessionView) => applyPreferences({ view });
  const setSorting = (sorting: ListSort<SessionSortKey>) => applyPreferences({ sorting });

  return {
    ready,
    error,
    appliedFilters,
    view,
    setView,
    search: {
      appliedValue: search,
      apply: (search: string) => applyPreferences({ search }),
    },
    filters: {
      values: { programIds, cycleIds, sessionTypes, statuses },
      definitions: filterCategories,
      apply: applyPreferences,
    },
    table: {
      sorting,
      setSorting,
      columnWidths: layout.columnWidths,
      setColumnWidths: layout.setColumnWidths,
      hiddenColumns: layout.hiddenColumns,
      setHiddenColumns: layout.setHiddenColumns,
    },
  };
}
