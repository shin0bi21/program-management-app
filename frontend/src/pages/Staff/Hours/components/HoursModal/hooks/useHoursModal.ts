import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { createHoursSchema, type CreateHoursInput } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { getUser } from '../../../../../../auth/storage';
import { getDate } from '../../../../../../common/utils/date';
import type { HoursFormData } from '../../../types';

/** Initializes an editable Hours draft from the saved entry or calendar defaults. */
export default function useHoursModal({ item, context }: HoursFormData) {
  const form = useForm<CreateHoursInput>({
    resolver: zodResolver(createHoursSchema.body),
    defaultValues: {
      staffId: item?.staffId ?? context?.staffId ?? getUser()?.id ?? '',
      programId: item?.programId ?? '',
      category: item?.category,
      date: item?.date ?? context?.date ?? getDate(),
      hours: item?.hours,
      note: item?.note ?? '',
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
