import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

import PageContainer from '../../../../../common/components/PageContainer/PageContainer';
import useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import { programSortKeySchema, type ProgramTableRow } from '../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import ProgramTable from './ProgramTable';

const PROGRAM_TABLE_QUERY_KEY = ['programs', 'table'] as const;
const scope = 'assigned';
const program: Program = {
  id: 'program-1', title: 'Art', enrollmentRequired: true, minAge: null, maxAge: null,
  defaultDayOfWeek: 'tuesday', defaultStartTime: '17:00', defaultEndTime: '19:30', description: null, categoryIds: ['session', 'planning_prep'], type: 'youth',
};
const operations: ProgramTableRow = {
  id: 'operations', title: 'Operations', description: null, type: 'internal', enrollmentRequired: null,
  minAge: null, maxAge: null, defaultDayOfWeek: null, defaultStartTime: null, defaultEndTime: null,
};
const activeCycle: ProgramCycleAssignment = {
  programId: program.id, cycleId: 'cycle-1', program: program.title, cycle: 'Fall',
  enrollmentRequired: true, minAge: null, maxAge: null, startsOn: '2026-09-01', endsOn: '2026-12-01',
  status: 'active', enrolledCount: 12, uniqueAttendeeCount: 10,
};

/**
 * Displays a seeded program table for browser layout checks without network reads.
 * @example <ProgramManagementTable />
 */
export function ProgramManagementTable() {
  const preferences = useTablePreferences({
    key: 'program-preferences',
    sortKeys: programSortKeySchema.options,
    defaultSorting: [{ id: 'title', desc: false }],
  });
  const [selectedProgram, setSelectedProgram] = useState<ProgramTableRow>();
  const [client] = useState(() => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData([...PROGRAM_TABLE_QUERY_KEY, scope, preferences.sorting], {
      pages: [{ rows: [program, operations], nextCursor: null }],
      pageParams: [null],
    });
    return queryClient;
  });

  return <QueryClientProvider client={client}>
    <PageContainer
      title="Programs"
      ariaLabel="Program management"
      table={<ProgramTable
        assignments={{
          assignments: [activeCycle], loading: false, ready: true, error: '', refresh: async () => {},
        }}
        queryKey={PROGRAM_TABLE_QUERY_KEY}
        scope={scope}
        preferences={preferences}
        selectedProgramId={selectedProgram?.id}
        onProgramSelect={setSelectedProgram}
        canWrite actions={{ editProgram: () => {}, manageProgramCycles: () => {} }}
      />}
    />
  </QueryClientProvider>;
}
