import { useMemo } from 'react';
import type { ProgramReference } from '../../../../common/features/referenceData/api/referenceData.api';
import useAccountPreferences from '../../../../common/features/Preferences/account/useAccountPreferences';
import { programFilter } from '../../../../common/features/referenceData/filters';
import {
  preferenceOptions,
  preferenceIds,
  type PagePreferences,
} from '../../../../common/features/Preferences/preferences';
import type { LeadFilters, LeadOrigin, LeadStatus, LeadSubmitterRole } from '../../types';

const statuses: LeadStatus[] = ['new', 'contacted', 'eligible', 'ineligible', 'deferred', 'closed', 'signed_up'];
const externalSubmitterRoles: LeadSubmitterRole[] = ['youth', 'parent', 'guardian'];

export type LeadPreferences = PagePreferences<LeadFilters, Omit<LeadFilters, 'search' | 'origins'>>;

/**
 * Restores lead preferences and supplies applied filters restricted to the selected origin.
 * @param origin - Lead collection whose filters are being edited.
 * @param preferenceKey - Account preference record for that collection.
 * @param programs - Available program choices.
 * @param programsLoading - Whether program choices are still loading.
 * @param programsError - Failed program lookup; preserves unverified selections.
 * @example Internal leads discard saved external submitter-role filters.
 */
export default function useLeadPreferences(
  origin: LeadOrigin,
  preferenceKey: 'outreach-external-leads-filters' | 'outreach-internal-leads-filters',
  programs: ProgramReference[],
  programsLoading: boolean,
  programsError: string | null,
): LeadPreferences {
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: preferenceKey,
    waiting: programsLoading,
    filters: {
      statuses: preferenceOptions(statuses),
      programIds: preferenceIds(programsLoading || programsError ? undefined : programs.map(program => program.id)),
      submitterRoles: preferenceOptions(origin === 'external' ? externalSubmitterRoles : []),
    },
  });

  const filterDefinitions = useMemo(() => [
    programFilter(programs),
    { id: 'statuses' as const, label: 'Status', options: statuses.map(status => ({ id: status, label: statusLabel(status) })) },
    ...(origin === 'external' ? [{
      id: 'submitterRoles' as const,
      label: 'Filled Out By',
      options: externalSubmitterRoles.map(role => ({ id: role, label: statusLabel(role) })),
    }] : []),
  ], [origin, programs]);

  const appliedFilters = useMemo<LeadFilters>(
    () => ({ search: preferences.search, origins: [origin], ...preferences.filters }),
    [origin, preferences.filters, preferences.search],
  );

  return {
    ready,
    error,
    appliedFilters,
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
