import { sql } from '../../../../../common/db/client.ts';

export const cycleStatus = sql`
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

  ${cycleStatus} AS status
`;
