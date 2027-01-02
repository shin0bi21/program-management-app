import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { setSchoolSchema } from '../../../../../../backend/src/features/youth/schools/contracts/school.schemas';
import type { SchoolReference } from '../../../../../../backend/src/common/referenceData/schools/contracts/schoolReferenceData.schemas';

export interface UseSchoolFormOptions {
  school?: SchoolReference;
}

/** Initializes and validates one mounted school name draft. */
export default function useSchoolForm({ school }: UseSchoolFormOptions) {
  return useForm({
    resolver: zodResolver(setSchoolSchema.body),
    defaultValues: { name: school?.name ?? '' },
  });
}
