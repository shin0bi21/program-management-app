import { useMemo } from 'react';
import type { ProgramReference } from '../../../../common/features/referenceData/api/referenceData.api';
import usePreferences from '../../../../common/features/Preferences/hooks/usePreferences';
import useTableLayout from '../../../../common/features/Preferences/hooks/useTableLayout';
import {
  preferenceOptions,
  preferenceIds,
  preferenceText,
  fixedPreference,
  preferenceSorting,
} from '../../../../common/features/Preferences/preferences';
import type { PageFilterPreferences, PageSearchPreferences } from '../../../../common/components/PageContainer/PageContainer.types';
import type { ListSort } from '../../../../common/components/Table/Table.types';
import type { LeadFilters, LeadOrigin, LeadSortKey, LeadStatus, LeadSubmitterRole } from '../../types';

const statuses: LeadStatus[] = ['new', 'contacted', 'eligible', 'ineligible', 'deferred', 'closed', 'signed_up'];
const externalSubmitterRoles: LeadSubmitterRole[] = ['youth', 'parent', 'guardian'];
const DEFAULT_SORTING: ListSort<LeadSortKey> = { key: 'created', direction: 'desc' };


export interface LeadPreferences {
  ready: boolean;
  error: string | null;
  appliedFilters: LeadFilters;
  search: PageSearchPreferences;
  filters: PageFilterPreferences<Omit<LeadFilters, 'search' | 'origins'>>;
  table: ReturnType<typeof useTableLayout> & {
    sorting: ListSort<LeadSortKey>;
    setSorting: (sorting: ListSort<LeadSortKey>) => void;
  };
}

/**
 * Restores lead preferences and supplies applied filters restricted to the selected origin.
 * @param origin - Lead collection whose filters are being edited.
 * @param preferenceKey - Account preference record for that collection.
 * @param programs - Available program choices.
 * @param programsLoading - Whether program choices are still loading.
 * @param programsError - Failed program lookup; preserves unverified selections.
 * @param tableKeys - Supported sorting and layout columns.
 * @example Internal leads discard saved external submitter-role filters.
 */
export function useLeadPreferences(
  origin: LeadOrigin,
  preferenceKey: 'outreach-external-leads-filters' | 'outreach-internal-leads-filters',
  programs: ProgramReference[],
  programsLoading: boolean,
  programsError: string | null,
  tableKeys: readonly LeadSortKey[],
): LeadPreferences {
  const layout = useTableLayout({ key: preferenceKey, tableKeys });
  const { preferences, applyPreferences, ready, error } = usePreferences({
    key: preferenceKey,
    waiting: programsLoading,
    fields: {
      search: preferenceText(),
      statuses: preferenceOptions(statuses),
      programIds: preferenceIds(programsLoading || programsError ? undefined : programs.map(program => program.id)),
      origins: fixedPreference([origin]),
      submitterRoles: preferenceOptions(origin === 'external' ? externalSubmitterRoles : []),
      sorting: preferenceSorting(tableKeys, DEFAULT_SORTING),
    },
  });

  const filterCategories = useMemo(() => [
    { id: 'programIds' as const, label: 'Program', options: programs.map(({ id, title }) => ({ id, label: title })) },
    { id: 'statuses' as const, label: 'Status', options: statuses.map(status => ({ id: status, label: statusLabel(status) })) },
    ...(origin === 'external' ? [{
      id: 'submitterRoles' as const,
      label: 'Filled Out By',
      options: externalSubmitterRoles.map(role => ({ id: role, label: statusLabel(role) })),
    }] : []),
  ], [origin, programs]);

  const appliedFilters: LeadFilters = {
    search: preferences.search,
    statuses: preferences.statuses,
    programIds: preferences.programIds,
    origins: preferences.origins,
    submitterRoles: preferences.submitterRoles,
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
        statuses: preferences.statuses,
        programIds: preferences.programIds,
        submitterRoles: preferences.submitterRoles,
      },
      definitions: filterCategories,
      apply: applyPreferences,
    },
    table: {
      sorting: preferences.sorting,
      setSorting: (sorting: ListSort<LeadSortKey>) => applyPreferences({ sorting }),
      columnWidths: layout.columnWidths,
      setColumnWidths: layout.setColumnWidths,
      hiddenColumns: layout.hiddenColumns,
      setHiddenColumns: layout.setHiddenColumns,
    },
  };
}

/**
 * Displays an underscore-separated filter value as capitalized words.
 * @param value - A nonempty status or submitter-role key.
 * @example statusLabel('signed_up') // "Signed Up"
 */
function statusLabel(value: string) {
  return value
    .split('_')
    .map(part => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}
