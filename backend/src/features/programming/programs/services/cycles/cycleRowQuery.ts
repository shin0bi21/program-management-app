import { sql } from '../../../../../common/db/client.ts';

export interface CycleRow {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string;
  state: 'active' | 'upcoming' | 'completed';
}

export const cycleState = sql`
  CASE
    WHEN CURRENT_DATE < cycle.starts_on THEN 'upcoming'
    WHEN CURRENT_DATE > cycle.ends_on THEN 'completed'
    ELSE 'active'
  END
`;
export const cycleRowColumns = sql`
  cycle.id,
  cycle.title,
  cycle.starts_on,
  cycle.ends_on,

  ${cycleState} AS state
`;
