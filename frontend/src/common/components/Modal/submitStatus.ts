export type SubmitStatus = 'idle' | 'submitting' | 'success' | 'error';

export type SubmitStatusMessages = Partial<Record<Exclude<SubmitStatus, 'idle'>, string>>;

export type ModalAction = 'add' | 'update' | 'delete';

/** Standard success feedback for each record action; custom success messages override it. */
export const SUCCESS_MESSAGES: Record<ModalAction, string> = {
  add: 'Added successfully.',
  update: 'Updated successfully.',
  delete: 'Deleted successfully.',
};


/**
 * Selects the current phase of the mounted form's submission.
 * @param isSubmitting - The form is handling a submission.
 * @param isSubmitSuccessful - The form completed a successful submission.
 * @param error - Message for a submission failure shown in the dialog.
 * @example getFormSubmitStatus(false, false, 'Save failed') // 'error'
 */
export function getFormSubmitStatus(isSubmitting: boolean, isSubmitSuccessful: boolean, error?: string): SubmitStatus {
  if (isSubmitting) return 'submitting';
  if (error) return 'error';
  if (isSubmitSuccessful) return 'success';
  return 'idle';
}
