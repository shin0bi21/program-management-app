import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';

import { setProgramSchema, type SetProgramInput } from '../../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import type { ProgramModalTarget } from '../../../types';
import type { ModalAction } from '../../../../../../common/components/Modal/submitStatus';

export interface UseProgramModalOptions {
  target: ProgramModalTarget;
  onSave: (data: SetProgramInput) => Promise<void>;
}

/**
 * Owns one mounted program editor and hands the validated program to the page owner.
 * @param options - Active add/edit target and save callback.
 * @example useProgramModal({ target: { mode: 'add' }, onSave }) // empty new-program draft
 */
export default function useProgramModal({ target, onSave }: UseProgramModalOptions) {
  const program = target.mode === 'edit' ? target.program : null;
  const form = useForm({
    resolver: zodResolver(setProgramSchema.body),
    defaultValues: {
      title: program?.title ?? '',
      description: program?.description ?? '',
      minAge: program?.minAge ?? null,
      maxAge: program?.maxAge ?? null,
      defaultDayOfWeek: program?.defaultDayOfWeek ?? null,
      defaultStartTime: program?.defaultStartTime ?? null,
      defaultEndTime: program?.defaultEndTime ?? null,
      enrollmentRequired: program?.enrollmentRequired ?? false,
    },
  });
  const save = useMutation({ mutationFn: (input: SetProgramInput) => onSave(input) });
  const { field: defaultDayOfWeekField } = useController({ control: form.control, name: 'defaultDayOfWeek' });
  const { field: enrollmentRequiredField } = useController({ control: form.control, name: 'enrollmentRequired' });
  const draft = form.watch();

  /**
   * Selects the default session day; clearing it also blanks both default times,
   * because the three schedule defaults save together or not at all.
   * @example selectDefaultDayOfWeek('') // clears the day, start time, and end time
   */
  const selectDefaultDayOfWeek = (day: string) => {
    defaultDayOfWeekField.onChange(day || null);
    if (day) return;

    form.setValue('defaultStartTime', null);
    form.setValue('defaultEndTime', null);
  };

  const action: ModalAction = program ? 'update' : 'add';
  return {
    draft,
    register: form.register,
    errors: form.formState.errors,
    save,
    action,
    statusMessages: {
      pending: program ? `Updating ${draft.title}...` : `Adding ${draft.title}...`,
      error: program ? 'Could not update program' : 'Could not create program',
    },
    selectDefaultDayOfWeek,
    selectEnrollmentRequired: enrollmentRequiredField.onChange,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
