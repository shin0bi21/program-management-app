import type { Hours } from '../../../../../backend/src/features/staff/hours/contracts/hours.schemas';

export type AddHoursFormContext = Pick<Hours, 'staffId' | 'date' | 'type'>;

export type HoursFormTarget =
  | { mode: 'add'; context: Partial<AddHoursFormContext> }
  | { mode: 'edit'; item: Hours };

export interface HoursCalendarCache {
  upsert: (item: Hours) => void;
  remove: (itemId: Hours['id']) => void;
}
