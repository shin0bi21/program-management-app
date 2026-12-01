import { useMemo } from 'react';
import type { ProgramReference, SchoolReference } from '../../../../common/features/referenceData/api/referenceData.api';
import type { ProgramCycle } from '../../../../common/features/programming/cycles/types';
import usePreferences from '../../../../common/features/Preferences/hooks/usePreferences';
import useTableLayout from '../../../../common/features/Preferences/hooks/useTableLayout';
import {
  preferenceIds,
  preferenceText,
  preferenceSorting,
} from '../../../../common/features/Preferences/preferences';
import type { PageFilterPreferences, PageSearchPreferences } from '../../../../common/components/PageContainer/PageContainer.types';
import type { ListSort } from '../../../../common/components/Table/Table.types';
import type { YouthFilters, YouthSortKey } from '../../types';

interface UseYouthPreferencesOptions {
  role: string | null;
  programs: ProgramReference[];
  programsLoading: boolean;
  programsError?: string | null;
  cycles: ProgramCycle[];
  cyclesLoading: boolean;
  cyclesError?: string | null;
  schools: SchoolReference[];
  schoolsLoading: boolean;
  schoolsError?: string | null;
  tableKeys: readonly YouthSortKey[];
}

const DEFAULT_SORTING: ListSort<YouthSortKey> = { key: 'firstName', direction: 'asc' };


export interface YouthPreferences {
  ready: boolean;
  error: string | null;
  appliedFilters: YouthFilters;
  search: PageSearchPreferences;
  filters: PageFilterPreferences<Omit<YouthFilters, 'search'>>;
  table: ReturnType<typeof useTableLayout> & {
    sorting: ListSort<YouthSortKey>;
    setSorting: (sorting: ListSort<YouthSortKey>) => void;
  };
}

/**
 * Restores youth preferences and supplies applied filters with role-specific program defaults.
 * @param options - Role, available programs, cycles, and schools, dependency status, and table keys.
 * @example A staff user without saved preferences starts with their available programs selected.
 */
export function useYouthPreferences({
  role,
  programs,
  programsLoading,
  programsError,
  cycles,
  cyclesLoading,
  cyclesError,
  schools,
  schoolsLoading,
  schoolsError,
  tableKeys,
}: UseYouthPreferencesOptions): YouthPreferences {
  const layout = useTableLayout({ key: 'youth-profile-filters', tableKeys });
  const { preferences, applyPreferences, ready, error } = usePreferences({
    key: 'youth-profile-filters',
    waiting: programsLoading || cyclesLoading || schoolsLoading || role === null,
    fields: {
      search: preferenceText(),
      programIds: preferenceIds(
        programsLoading || programsError ? undefined : programs.map(program => program.id),
        role === 'staff' ? programs.map(program => program.id) : [],
      ),
      cycleIds: preferenceIds(
        cyclesLoading || cyclesError ? undefined : cycles.map(cycle => cycle.id),
      ),
      schoolIds: preferenceIds(
        schoolsLoading || schoolsError ? undefined : schools.map(school => school.id),
      ),
      sorting: preferenceSorting(tableKeys, DEFAULT_SORTING),
    },
  });

  const filterCategories = useMemo(() => [
    {
      id: 'programIds' as const,
      label: 'Program',
      options: programs.map(({ id, title }) => ({ id, label: title })),
    },
    {
      id: 'cycleIds' as const,
      label: 'Cycle',
      options: cycles.map(({ id, title }) => ({ id, label: title })),
    },
    {
      id: 'schoolIds' as const,
      label: 'School',
      options: schools.map(({ id, name }) => ({ id, label: name })),
    },
  ], [programs, cycles, schools]);

  const appliedFilters: YouthFilters = {
    search: preferences.search,
    programIds: preferences.programIds,
    cycleIds: preferences.cycleIds,
    schoolIds: preferences.schoolIds,
  };

  return {
    ready,
    error,
    appliedFilters,
    search: {
      appliedValue: preferences.search,
      apply: (search: string) => applyPreferences({ search }),
    },
    filters: {
      values: {
        programIds: preferences.programIds,
        cycleIds: preferences.cycleIds,
        schoolIds: preferences.schoolIds,
      },
      definitions: filterCategories,
      apply: applyPreferences,
    },
    table: {
      sorting: preferences.sorting,
      setSorting: (sorting: ListSort<YouthSortKey>) => applyPreferences({ sorting }),
      columnWidths: layout.columnWidths,
      setColumnWidths: layout.setColumnWidths,
      hiddenColumns: layout.hiddenColumns,
      setHiddenColumns: layout.setHiddenColumns,
    },
  };
}
