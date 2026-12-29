import { useMemo } from 'react';
import type { ReferenceDataQuery } from '../../../../common/features/referenceData/hooks/useReferenceData';
import type { ProgramReference } from '../../../../../../backend/src/common/referenceData/programs/contracts/programReferenceData.schemas';
import useFilterPreferences from '../../../../common/features/Preferences/account/filters/useFilterPreferences';
import useSearchPreference from '../../../../common/features/Preferences/account/search/useSearchPreference';
import useTablePreferences from '../../../../common/features/Preferences/device/table/useTablePreferences';
import { programFilter } from '../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../common/features/Preferences/preferences.utils';
import { externalLeadSubmitterRoleSchema, leadStatusSchema, type LeadOrigin, type LeadSubmitterRole, type LeadFilters } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import { leadSortKeySchema } from '../../../../../../backend/src/features/outreach/leads/table/contracts/leadTable.schemas';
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

  const table = useTablePreferences({
    key: preferenceKey,
    sortKeys: leadSortKeySchema.options,
    defaultSorting: [{ id: 'created', desc: true }],
  });
  const search = useSearchPreference(preferenceKey);
  const filters = useFilterPreferences({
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
    () => ({ search: search.appliedValue, origins: [origin], ...filters.values }),
    [filters.values, origin, search.appliedValue],
  );

  return {
    ready: search.ready && filters.ready,
    error: search.error ?? filters.error,
    table,
    appliedFilters,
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
