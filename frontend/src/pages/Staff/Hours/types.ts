import type { MutableRefObject } from 'react';
import type { ConfirmAction } from '../../../common/components/ConfirmModal/types';
import type { Task } from '../Tasks/types';

export const HOURS_CATEGORIES = [
  'program_delivery',
  'planning_prep',
  'meeting',
  'administration',
  'accounting',
  'marketing',
  'outreach',
  'maintenance',
  'other',
] as const;

export type HoursCategory = typeof HOURS_CATEGORIES[number];

export const HOURS_TYPES = ['task', 'session', 'regular'] as const;
export type HoursType = typeof HOURS_TYPES[number];

export interface Hours {
  id: string;
  staffId: string;
  programId: string | null;
  category: HoursCategory;
  date: string;
  hours: number;
  note: string;
  taskId: string | null;
  sessionId: string | null;

  firstName: string;
  lastName: string;

  program: string | null;

  cycleId: string;
  cycle: string;
  cycleStartsOn: string;
  cycleEndsOn: string;

  taskTitle: string | null;

  sessionTitle: string | null;

  categoryLabel: string;
  type: HoursType;
}

// Table and filter values.
export const HOURS_TABLE_KEYS = ['firstName', 'lastName', 'date', 'program', 'cycle', 'category', 'hours', 'note', 'type'] as const;
export type HoursSortKey = typeof HOURS_TABLE_KEYS[number];

export type AddHoursFormContext = Pick<Hours, 'staffId' | 'date' | 'type'>;

export type HoursFormTarget =
  | { mode: 'add'; context: Partial<AddHoursFormContext> }
  | { mode: 'edit'; item: Hours }
  | { mode: 'task'; task: Pick<Task, 'id' | 'staffId' | 'title'> };

export type SaveHoursHandler = (input: Partial<Hours>, completeTask: boolean) => Promise<void>;

export interface HoursActions {
  add: (context: Partial<AddHoursFormContext>) => void;
  edit: (item: Hours) => void;
  move: (item: Hours, date: Hours['date']) => Promise<void>;
  delete: (item: Hours) => void;
  modal: {
    target: HoursFormTarget | null;
    save: SaveHoursHandler;
    close: () => void;
  };
  confirmation: {
    action: ConfirmAction | null;
    close: () => void;
  };
  actionError: string | null;
  calendarCacheRef: MutableRefObject<HoursCalendarCache | null>;
}

export interface HoursFilters {
  staffIds: Hours['staffId'][];
  categories: HoursCategory[];
  programIds: NonNullable<Hours['programId']>[];
  types: Hours['type'][];
  cycleIds: Hours['cycleId'][];
  search: string;
}

export interface HoursCalendarCache {
  upsert: (item: Hours) => void;
  remove: (itemId: Hours['id']) => void;
}

export interface HoursBreakdownItem {
  label: string;
  hours: number;
}
