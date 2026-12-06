import { useMemo } from 'react';
import type { ProgramReference } from '../../../../common/features/referenceData/api/referenceData.api';
import useAccountPreferences from '../../../../common/features/Preferences/account/useAccountPreferences';
import { programFilter } from '../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceOptions,
  preferenceIds,
  type PagePreferences,
} from '../../../../common/features/Preferences/preferences';
import {
  EXTERNAL_LEAD_SUBMITTER_ROLES,
  LEAD_STATUSES,
  type LeadFilters,
  type LeadOrigin,
  type LeadPreferenceKey,
  type LeadSubmitterRole,
} from '../../types';
import { formatLeadLabel } from '../../utils/leadLabels';

type LeadPreferences = PagePreferences<LeadFilters, Omit<LeadFilters, 'search' | 'origins'>>;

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
  preferenceKey: LeadPreferenceKey,
  programs: ProgramReference[],
  programsLoading: boolean,
  programsError: string | null,
): LeadPreferences {
  const availableProgramIds = availableIds(programs, programsLoading || Boolean(programsError));

  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: preferenceKey,
    waiting: programsLoading,
    filters: {
      statuses: preferenceOptions(LEAD_STATUSES),
      programIds: preferenceIds(availableProgramIds),
      submitterRoles: preferenceOptions<LeadSubmitterRole>(
        origin === 'external' ? EXTERNAL_LEAD_SUBMITTER_ROLES : [],
      ),
    },
  });

  const filterDefinitions = useMemo(() => [
    programFilter(programs),
    { id: 'statuses' as const, label: 'Status', options: LEAD_STATUSES.map(status => ({ id: status, label: formatLeadLabel(status) })) },
    ...(origin === 'external' ? [{
      id: 'submitterRoles' as const,
      label: 'Filled Out By',
      options: EXTERNAL_LEAD_SUBMITTER_ROLES.map(role => ({ id: role, label: formatLeadLabel(role) })),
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
