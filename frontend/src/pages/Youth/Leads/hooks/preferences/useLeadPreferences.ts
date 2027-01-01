import { useMemo } from 'react';
import type { ReferenceDataQuery } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { ProgramReference } from '../../../../../../../backend/src/common/referenceData/programs/contracts/programReferenceData.schemas';
import useFilterPreferences from '../../../../../common/features/Preferences/account/filters/useFilterPreferences';
import useSearchPreference from '../../../../../common/features/Preferences/account/search/useSearchPreference';
import useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import { programFilter } from '../../../../../common/features/referenceData/filters';
import {
  availableIds,
  preferenceList,
} from '../../../../../common/features/Preferences/preferences.utils';
import { leadStatusSchema, leadSubmitterRoleSchema, type LeadFilters } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import { leadSortKeySchema } from '../../../../../../../backend/src/features/outreach/leads/table/contracts/leadTable.schemas';
import { formatLeadLabel } from '../../utils/leadLabels';

/**
 * Restores lead preferences and supplies applied filters.
 * @param programData - Available programs and their request status.
 * @example useLeadPreferences(programData)
 */
export default function useLeadPreferences(programData: ReferenceDataQuery<ProgramReference[]>) {
  const availableProgramIds = availableIds(programData.data, programData);

  const table = useTablePreferences({
    key: 'lead-preferences',
    sortKeys: leadSortKeySchema.options,
    defaultSorting: [{ id: 'created', desc: true }],
  });
  const search = useSearchPreference('lead-preferences');
  const filters = useFilterPreferences({
    key: 'lead-preferences',
    waiting: programData.isLoading,
    filters: {
      statuses: preferenceList({ allowed: leadStatusSchema.options }),
      programIds: preferenceList({ available: availableProgramIds }),
      submitterRoles: preferenceList({ allowed: leadSubmitterRoleSchema.options }),
    },
  });

  const filterDefinitions = useMemo(() => [
    programFilter(programData.data),
    { id: 'statuses' as const, label: 'Status', options: leadStatusSchema.options.map(status => ({ id: status, label: formatLeadLabel(status) })) },
    { id: 'submitterRoles' as const, label: 'Filled Out By', options: leadSubmitterRoleSchema.options.map(role => ({ id: role, label: formatLeadLabel(role) })) },
  ], [programData.data]);

  const appliedFilters = useMemo<LeadFilters>(
    () => ({ search: search.appliedValue, ...filters.values }),
    [filters.values, search.appliedValue],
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
