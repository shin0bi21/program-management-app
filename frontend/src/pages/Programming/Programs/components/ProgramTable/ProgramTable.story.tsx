import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';

import PageContainer from '../../../../../common/components/PageContainer/PageContainer';
import type { Program, ProgramTableRow } from '../../types';
import ProgramTable from './ProgramTable';

const PROGRAM_TABLE_QUERY_KEY = ['programs', 'table'] as const;
const program: Program = {
  id: 'program-1', title: 'Art', enrollmentRequired: true, minAge: null, maxAge: null,
  defaultDayOfWeek: 'tuesday', defaultStartTime: '17:00', defaultEndTime: '19:30', timezone: 'America/Toronto', type: 'youth',
};
const operations: ProgramTableRow = { id: 'operations', title: 'Operations', type: 'internal' };
const cycle = {
  id: 'cycle-1', title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2026-12-31', state: 'active' as const,
};

/**
 * Displays a seeded program table for browser layout checks without network reads.
 * @example <ProgramManagementTable />
 */
export function ProgramManagementTable(): ReactElement {
  const [selectedProgram, setSelectedProgram] = useState<ProgramTableRow>();
  const [client] = useState(() => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData([...PROGRAM_TABLE_QUERY_KEY, { assignedOnly: true }], {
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
          assignments: [{
            programId: program.id, program: program.title, cycleId: cycle.id, cycle: cycle.title,
            startsOn: cycle.startsOn, endsOn: cycle.endsOn, state: cycle.state,
            enrollmentRequired: true, minAge: null, maxAge: null, enrolledCount: 0,
            uniqueAttendeeCount: 0,
          }],
          loading: false, ready: true, error: '', refresh: async () => {},
        }}
        queryKey={PROGRAM_TABLE_QUERY_KEY}
        filters={{ assignedOnly: true }}
        selectedProgramId={selectedProgram?.id}
        onProgramSelect={setSelectedProgram}
        canWrite onEdit={() => {}} onManageCycles={() => {}}
      />}
    />
  </QueryClientProvider>;
}
