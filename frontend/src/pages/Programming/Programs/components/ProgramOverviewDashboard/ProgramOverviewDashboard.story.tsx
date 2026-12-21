import { useMemo } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProgramOverviewDashboard from './ProgramOverviewDashboard';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import { PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY } from '../../hooks/actions/programCycleAssignmentCache';
import type { Attendance } from '../../../../../../../backend/src/common/contracts/attendance.schemas';

const program: Program = {
  id: 'program-1', title: 'Art', enrollmentRequired: true, minAge: null, maxAge: null,
  defaultDayOfWeek: 'tuesday', defaultStartTime: '17:00', defaultEndTime: '19:30', description: null, categoryIds: ['session', 'planning_prep'], type: 'youth',
};

/**
 * Shows the program overview with seeded summary data or a pending query.
 * @param props.loading - Keeps the summary request pending for loading-state browser checks.
 * @example <ProgramDashboard loading />
 */
export function ProgramDashboard({ loading = false }: { loading?: boolean }) {
  const client = useMemo(() => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    const queryKey = [...PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY, { programId: program.id, includeAllPrograms: false }];
    if (loading) {
      void queryClient.fetchQuery({ queryKey, queryFn: () => new Promise<ProgramCycleAssignment[]>(() => {}) });
    } else {
      queryClient.setQueryData<ProgramCycleAssignment[]>(queryKey, [{
        programId: program.id, program: program.title,
        enrollmentRequired: true, minAge: null, maxAge: null,
        cycleId: 'cycle-1', cycle: 'Current Cycle', startsOn: '2020-01-01', endsOn: '2099-12-31', status: 'active',
        enrolledCount: 12,
        uniqueAttendeeCount: 10,
      }]);
      queryClient.setQueryData<Attendance>(['programs', 'cycle-attendance', program.id, 'cycle-1'], { groups: [{
        programCycle: {
          programId: program.id, program: program.title, cycleId: 'cycle-1', cycle: 'Current Cycle', enrollmentRequired: true,
        },
        youth: [],
        averageAttendance: 75,
      }] });
    }
    return queryClient;
  }, [loading]);

  return <QueryClientProvider key={loading ? 'loading' : 'loaded'} client={client}>
    <div style={{ width: 'min(100%, 360px)' }}>
      <ProgramOverviewDashboard program={program} canManageRoster canViewYouthReport onManageRoster={() => {}} />
    </div>
  </QueryClientProvider>;
}
