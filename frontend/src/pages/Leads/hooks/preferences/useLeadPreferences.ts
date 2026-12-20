import { useMemo } from 'react';
import type { ProgramReference } from '../../../../../../backend/src/features/referenceData/common/contracts/referenceData.schemas';
import useAccountPreferences from '../../../../common/features/Preferences/account/useAccountPreferences';
import { programFilter } from '../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceOptions,
  preferenceIds,
} from '../../../../common/features/Preferences/preferences';
import { externalLeadSubmitterRoleSchema, leadStatusSchema, type LeadOrigin, type LeadSubmitterRole, type LeadFilters } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { PreferenceKey } from '../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { formatLeadLabel } from '../../utils/leadLabels';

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
  preferenceKey: PreferenceKey,
  programs: ProgramReference[],
  programsLoading: boolean,
  programsError: string | null,
) {
  const availableProgramIds = availableIds(programs, programsLoading || Boolean(programsError));

  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: preferenceKey,
    waiting: programsLoading,
    filters: {
      statuses: preferenceOptions(leadStatusSchema.options),
      programIds: preferenceIds(availableProgramIds),
      submitterRoles: preferenceOptions<LeadSubmitterRole>(
        origin === 'external' ? externalLeadSubmitterRoleSchema.options : [],
      ),
    },
  });

  const filterDefinitions = useMemo(() => [
    programFilter(programs),
    { id: 'statuses' as const, label: 'Status', options: leadStatusSchema.options.map(status => ({ id: status, label: formatLeadLabel(status) })) },
    ...(origin === 'external' ? [{
      id: 'submitterRoles' as const,
      label: 'Filled Out By',
      options: externalLeadSubmitterRoleSchema.options.map(role => ({ id: role, label: formatLeadLabel(role) })),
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
      apply: (search: string) => applyPreferences({ search }),
    },
    filters: {
      values: preferences.filters,
      definitions: filterDefinitions,
      apply: (filters: Partial<typeof preferences.filters>) => applyPreferences({ filters }),
    },
  };
}
