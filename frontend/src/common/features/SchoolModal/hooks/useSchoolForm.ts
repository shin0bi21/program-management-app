import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

import { getErrorMessage } from '../../../../http/errors';
import { getFormSubmitStatus } from '../../../components/Modal/submitStatus';
import { referenceDataKeys } from '../../referenceData/hooks/useReferenceData';
import { deleteSchool, setSchool } from '../api/schoolModal.api';
import type { School, SchoolAction, SchoolSelection } from '../types';

export interface UseSchoolFormOptions {
  action: SchoolAction;
  selection: SchoolSelection;
  onClose: () => void;
}

interface SchoolDraft {
  name: string;
}

/**
 * Owns the mounted school draft and reconciles the school list and selection after saving.
 * @param options - The school action, affected selector, and callback that closes the form.
 * @example useSchoolForm({ action: { type: 'edit', school }, selection, onClose })
 */
export default function useSchoolForm({ action, selection, onClose }: UseSchoolFormOptions) {
  const queryClient = useQueryClient();
  const { register, handleSubmit, setError, formState } = useForm<SchoolDraft>({
    defaultValues: { name: action.type === 'edit' ? action.school.name : '' },
  });
  const deleting = action.type === 'delete';
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);

  /**
   * Saves or deletes the school, reconciles the cached list and the selector, then closes the form.
   * @example await submit() // adds the trimmed school and selects it
   */
  const submit = handleSubmit(async ({ name }) => {
    const trimmedName = name.trim();
    if (!deleting && !trimmedName) {
      setError('root.submission', { message: 'Enter a school name.' });
      return;
    }

    try {
      if (action.type === 'delete') {
        const schoolId = action.school.id;
        await deleteSchool(schoolId);
        queryClient.setQueryData<School[]>(referenceDataKeys.schools, current => (
          (current ?? []).filter(school => school.id !== schoolId)
        ));
        if (selection.schoolId === schoolId) selection.onChange('');
      } else {
        const schoolId = action.type === 'edit' ? action.school.id : undefined;
        const savedSchool = await setSchool({ name: trimmedName }, schoolId);
        queryClient.setQueryData<School[]>(referenceDataKeys.schools, current => {
          const schools = current ?? [];
          return schools.some(school => school.id === savedSchool.id)
            ? schools.map(school => school.id === savedSchool.id ? savedSchool : school)
            : [...schools, savedSchool];
        });
        if (action.type === 'add') selection.onChange(savedSchool.id);
      }
    } catch (cause) {
      setError('root.submission', {
        message: getErrorMessage(cause, deleting ? 'Failed to delete school' : 'Failed to save school'),
      });
      return;
    }

    onClose();
  });

  return {
    register,
    submitStatus,
    action: action.type === 'edit' ? 'update' as const : action.type,
    statusMessages: {
      submitting: deleting ? 'Deleting school...' : 'Saving school...',
      error,
    },
    submit,
  };
}
