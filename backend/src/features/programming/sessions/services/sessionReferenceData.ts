import type { SessionType } from '../../../../contracts/common/validation/programming.ts';

export const SESSION_TYPE_OPTIONS = [
  { id: 'Field Trip', name: 'Field Trip' },
  { id: 'Guest Speaker', name: 'Guest Speaker' },
  { id: 'Regular', name: 'Regular' },
] as const satisfies ReadonlyArray<{ id: SessionType; name: string }>;
