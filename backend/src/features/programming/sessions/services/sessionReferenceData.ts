import type { SessionReferenceData } from '../../../../contracts/programming/sessions/session.schemas.ts';

export const SESSION_TYPE_OPTIONS = [
  { id: 'Field Trip', name: 'Field Trip' },
  { id: 'Guest Speaker', name: 'Guest Speaker' },
  { id: 'Regular', name: 'Regular' },
] satisfies SessionReferenceData['sessionTypes'];
