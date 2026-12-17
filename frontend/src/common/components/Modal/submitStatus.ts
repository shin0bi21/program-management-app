import type { MutationStatus } from '@tanstack/react-query';

/** Dialog feedback for each phase of a form's save mutation. */
export type SubmitStatusMessages = Partial<Record<Exclude<MutationStatus, 'idle'>, string>>;

export type ModalAction = 'add' | 'update' | 'delete';

/** Standard success feedback for each record action; custom success messages override it. */
export const SUCCESS_MESSAGES: Record<ModalAction, string> = {
  add: 'Added successfully.',
  update: 'Updated successfully.',
  delete: 'Deleted successfully.',
};
