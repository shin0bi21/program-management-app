import { useQueryClient } from '@tanstack/react-query';
import { useForm, type UseFormHandleSubmit, type UseFormRegister } from 'react-hook-form';

import { getErrorMessage } from '../../../../http/errors';
import { getFormSubmitStatus, type SubmitStatus } from '../../../components/Modal/submitStatus';
import { referenceDataKeys } from '../../referenceData/hooks/useReferenceData';
import { createSchool, deleteSchool, setSchool } from '../api/schoolModal.api';
import type { School, SchoolAction, SchoolSelection } from '../types';

export interface UseSchoolFormOptions {
  action: SchoolAction;
  selection: SchoolSelection;
  onClose: () => void;
}

interface SchoolDraft {
  name: string;
}

interface SchoolFormResult {
  register: UseFormRegister<SchoolDraft>;
  submit: ReturnType<UseFormHandleSubmit<SchoolDraft>>;
  submitStatus: SubmitStatus;
  error: string | undefined;
  isFormLocked: boolean;
  canSubmit: boolean;
}

/**
 * Owns the mounted school draft and reconciles the school list and selection after saving.
 * @param options - The school action, affected selector, and callback that closes the form.
 * @example useSchoolForm({ action: { type: 'edit', school }, selection, onClose })
 */
export default function useSchoolForm({ action, selection, onClose }: UseSchoolFormOptions): SchoolFormResult {
  const queryClient = useQueryClient();
  const { register, watch, handleSubmit, setError, formState } = useForm<SchoolDraft>({
    defaultValues: { name: action.type === 'edit' ? action.school.name : '' },
  });
  const name = watch('name');
  const deleting = action.type === 'delete';
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const isFormLocked = submitStatus === 'submitting' || submitStatus === 'success';

  const submit = handleSubmit(async ({ name }) => {
    const trimmedName = name.trim();
    if (!deleting && !trimmedName) {
      setError('root.submission', { type: 'blocked' });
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
        const savedSchool = action.type === 'edit'
          ? await setSchool({ id: action.school.id, name: trimmedName })
          : await createSchool(trimmedName);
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
    submit,
    submitStatus,
    error,
    isFormLocked,
    canSubmit: deleting || Boolean(name.trim()),
  };
}
