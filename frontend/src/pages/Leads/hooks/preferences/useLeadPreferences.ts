import { useMemo } from 'react';
import type { ReferenceDataQuery } from '../../../../common/features/referenceData/hooks/useReferenceData';
import type { ProgramReference } from '../../../../../../backend/src/common/referenceData/contracts/referenceData.schemas';
import useAccountPreferences from '../../../../common/features/Preferences/account/hooks/useAccountPreferences/useAccountPreferences';
import useDevicePreferences from '../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';
import { programFilter } from '../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../common/features/Preferences/preferences.utils';
import { externalLeadSubmitterRoleSchema, leadSortKeySchema, leadStatusSchema, type LeadOrigin, type LeadSubmitterRole, type LeadFilters } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import type { PreferenceKey } from '../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { formatLeadLabel } from '../../utils/leadLabels';

interface LeadPreferencesOptions {
  origin: LeadOrigin;
  preferenceKey: PreferenceKey;
  programData: ReferenceDataQuery<ProgramReference[]>;
}

/**
 * Restores lead preferences and supplies applied filters restricted to the selected origin.
 * @param options - Lead collection origin, preference key, and program reference query.
 * @example Internal leads discard saved external submitter-role filters.
 */
export default function useLeadPreferences({
  origin,
  preferenceKey,
  programData,
}: LeadPreferencesOptions) {
  const availableProgramIds = availableIds(programData.data, programData);

  const { table } = useDevicePreferences({
    key: preferenceKey,
    sortKeys: leadSortKeySchema.options,
    defaultSorting: [{ id: 'created', desc: true }],
  });
  const { preferences, applyPreferences, ready, error } = useAccountPreferences({
    key: preferenceKey,
    waiting: programData.isLoading,
    filters: {
      statuses: preferenceList({ allowed: leadStatusSchema.options }),
      programIds: preferenceList({ available: availableProgramIds }),
      submitterRoles: preferenceList<LeadSubmitterRole>({
        allowed: origin === 'external' ? externalLeadSubmitterRoleSchema.options : [],
      }),
    },
  });

  const filterDefinitions = useMemo(() => [
    programFilter(programData.data),
    { id: 'statuses' as const, label: 'Status', options: leadStatusSchema.options.map(status => ({ id: status, label: formatLeadLabel(status) })) },
    ...(origin === 'external' ? [{
      id: 'submitterRoles' as const,
      label: 'Filled Out By',
      options: externalLeadSubmitterRoleSchema.options.map(role => ({ id: role, label: formatLeadLabel(role) })),
    }] : []),
  ], [origin, programData.data]);

  const appliedFilters = useMemo<LeadFilters>(
    () => ({ search: preferences.search, origins: [origin], ...preferences.filters }),
    [origin, preferences.filters, preferences.search],
  );

  return {
    ready,
    error,
    table,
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
