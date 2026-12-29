import { useQueryClient } from '@tanstack/react-query';

import ConfirmModal from '../../../components/ConfirmModal/ConfirmModal';
import useOpenModal from '../../../components/Modal/hooks/useOpenModal';
import type { SchoolReference } from '../../../../../../backend/src/common/referenceData/schools/contracts/schoolReferenceData.schemas';
import { referenceDataKeys } from '../../referenceData/hooks/useReferenceData';
import SchoolModal from '../SchoolModal';
import { deleteSchool, setSchool } from '../api/schoolModal.api';

export type SchoolAction =
  | { type: 'add' }
  | { type: 'edit'; school: SchoolReference }
  | { type: 'delete'; school: SchoolReference };

/** Opens school management and forwards saved changes to the originating selector. */
export default function useSchoolModal() {
  const queryClient = useQueryClient();
  const openModal = useOpenModal();

  return (action: SchoolAction, selection: { schoolId: string; onChange: (schoolId: string) => void }) => {
    if (action.type === 'delete') {
      const { school } = action;
      openModal(ConfirmModal, {
        title: 'Delete School',
        message: `Delete ${school.name}? Schools assigned to youth profiles cannot be deleted.`,
        action: 'delete',
        onConfirm: async () => {
          await deleteSchool(school.id);
          queryClient.setQueryData<SchoolReference[]>(referenceDataKeys.schools, current => (
            current?.filter(candidate => candidate.id !== school.id) ?? []
          ));
          if (selection.schoolId === school.id) selection.onChange('');
        },
      });
      return;
    }

    const school = action.type === 'edit' ? action.school : undefined;
    openModal(SchoolModal, {
      school,
      onSave: async name => {
        const savedSchool = await setSchool({ name }, school?.id);
        queryClient.setQueryData<SchoolReference[]>(referenceDataKeys.schools, current => {
          const schools = current ?? [];
          return schools.some(candidate => candidate.id === savedSchool.id)
            ? schools.map(candidate => candidate.id === savedSchool.id ? savedSchool : candidate)
            : [...schools, savedSchool];
        });
        if (action.type === 'add') selection.onChange(savedSchool.id);
      },
    });
  };
}
