import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { setProgramSchema, type Program } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';

export interface UseProgramModalOptions {
  program?: Program;
}

/**
 * Initializes one program draft and validates its fields before submission.
 * @param options - Saved program when editing.
 * @example useProgramModal({}) // empty new-program draft
 */
export default function useProgramModal({ program }: UseProgramModalOptions) {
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
      categoryIds: program?.categoryIds ?? [],
    },
  });
  const { field: defaultDayOfWeekField } = useController({ control: form.control, name: 'defaultDayOfWeek' });
  const { field: enrollmentRequiredField } = useController({ control: form.control, name: 'enrollmentRequired' });
  const { field: categoryIdsField } = useController({ control: form.control, name: 'categoryIds' });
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

  return {
    draft,
    register: form.register,
    errors: form.formState.errors,
    selectDefaultDayOfWeek,
    selectEnrollmentRequired: enrollmentRequiredField.onChange,
    selectCategoryIds: categoryIdsField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
