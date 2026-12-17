import type { SessionType } from '../../../../backend/src/contracts/common/validation/programming';

export interface Session {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  cancelledAt: string | null;
  description: string | null;
  cycleId: string;
  sessionType: SessionType;

  cycle: string;

  programId: string;
  program: string;
  enrollmentRequired: boolean;

  state: 'upcoming' | 'completed' | 'cancelled';
  movable: boolean;
}
