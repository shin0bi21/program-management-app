import type { Hours } from '../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';

export type AddHoursFormContext = Pick<Hours, 'staffId' | 'date'>;

export interface HoursFormData {
  item?: Hours;
  context?: Partial<AddHoursFormContext>;
}

export interface HoursCalendarCache {
  upsert: (item: Hours) => void;
  remove: (itemId: Hours['id']) => void;
}
