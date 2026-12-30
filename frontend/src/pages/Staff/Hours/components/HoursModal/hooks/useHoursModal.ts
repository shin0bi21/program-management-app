import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { setHoursSchema, type Hours, type SetHoursInput } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { useAuth } from '../../../../../../auth/session';
import { getDate } from '../../../../../../common/utils/date';

export interface UseHoursModalOptions {
  entry?: Hours;
  context?: Partial<Pick<Hours, 'staffId' | 'date'>>;
}

/** Initializes an editable Hours draft from the saved entry or calendar defaults. */
export default function useHoursModal({ entry, context }: UseHoursModalOptions) {
  const { user } = useAuth();
  const form = useForm<SetHoursInput>({
    resolver: zodResolver(setHoursSchema.body),
    defaultValues: {
      staffId: entry?.staffId ?? context?.staffId ?? user?.id ?? '',
      programId: entry?.programId ?? '',
      category: entry?.category,
      date: entry?.date ?? context?.date ?? getDate(),
      hours: entry?.hours,
      note: entry?.note ?? '',
    },
  });
  const { field: staffIdField } = useController({ control: form.control, name: 'staffId' });
  const { field: programIdField } = useController({ control: form.control, name: 'programId' });
  const { field: categoryField } = useController({ control: form.control, name: 'category' });

  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    selectStaffId: staffIdField.onChange,
    selectProgramId: (programId: string) => {
      if (programId === programIdField.value) return;
      programIdField.onChange(programId);
      categoryField.onChange(undefined);
    },
    selectCategory: categoryField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
