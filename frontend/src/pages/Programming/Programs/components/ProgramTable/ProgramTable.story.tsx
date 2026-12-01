import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';

import Button from '../../../../../common/components/Button/Button';
import PageContainer from '../../../../../common/components/PageContainer/PageContainer';
import type { PageMessageValue } from '../../../../../common/components/PageMessageOverlay/PageMessageOverlay';
import type { Program } from '../../types';
import CycleTable from '../CycleTable/CycleTable';
import { CYCLE_TABLE_QUERY_KEY } from '../CycleTable/queryKeys';
import ProgramTable from './ProgramTable';

const PROGRAM_TABLE_QUERY_KEY = ['programs', 'table'] as const;
const program: Program = {
  id: 'program-1', title: 'Art', enrollmentRequired: true, minAge: null, maxAge: null,
  defaultDayOfWeek: 'tuesday', defaultStartTime: '17:00', defaultEndTime: '19:30', timezone: 'America/Toronto',
};
const cycle = {
  id: 'cycle-1', title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2026-12-31', state: 'active' as const,
};

/**
 * Displays seeded program and cycle tables for browser layout checks without network reads.
 * @example Opening Manage Cycles shows Fall 2026 in the Cycles dialog.
 */
export function ManagementTables(): ReactElement {
  const [cyclesOpen, setCyclesOpen] = useState(false);
  const [selectedProgram, setSelectedProgram] = useState<Program>();
  const [programTableMessage, setProgramTableMessage] = useState<PageMessageValue>(null);
  const [assignmentsMessage, setAssignmentsMessage] = useState<PageMessageValue>(null);
  const [cycleTableMessage, setCycleTableMessage] = useState<PageMessageValue>(null);
  const [client] = useState(() => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData([...PROGRAM_TABLE_QUERY_KEY, { assignedOnly: true }], { pages: [{ rows: [program], nextCursor: null }], pageParams: [null] });
    queryClient.setQueryData([...CYCLE_TABLE_QUERY_KEY, { key: 'startsOn', direction: 'desc' }], { pages: [{ rows: [cycle], nextCursor: null }], pageParams: [null] });
    return queryClient;
  });

  return <QueryClientProvider client={client}>
    <PageContainer
      title="Programs"
      ariaLabel="Program management"
      messages={[programTableMessage, assignmentsMessage, cycleTableMessage]}
      actions={<Button onClick={() => setCyclesOpen(true)}>Manage Cycles</Button>}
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
        onMessageChange={setProgramTableMessage}
        onAssignmentsMessageChange={setAssignmentsMessage}
        canWrite onEdit={() => {}} onManageCycles={() => {}}
      />}
    />
    <CycleTable
      onEdit={() => {}} onDelete={() => {}}
      onMessageChange={setCycleTableMessage}
      isOpen={cyclesOpen}
      enabled={cyclesOpen}
      onClose={() => setCyclesOpen(false)}
      onAdd={() => {}}
    />
  </QueryClientProvider>;
}
