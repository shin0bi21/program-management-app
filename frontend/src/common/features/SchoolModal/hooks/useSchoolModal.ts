import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { referenceDataKeys } from '../../referenceData/hooks/useReferenceData';
import { deleteSchool, setSchool } from '../api/schoolModal.api';
import type { SchoolAction, SchoolSelection } from '../types';
import type { SchoolReference } from '../../../../../../backend/src/features/referenceData/contracts/referenceData.schemas';

interface SchoolSession {
  action: SchoolAction;
  selection: SchoolSelection;
}

/**
 * Keeps the active school action and the selector to update, and persists that action.
 * Draft and submission state belong to the mounted SchoolModal form or confirmation.
 * @example const schoolModal = useSchoolModal(); schoolModal.open({ type: 'add' }, selection)
 */
export default function useSchoolModal() {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<SchoolSession | null>(null);

  /** Opens an action with its supplied school and selector. @example open({ type: 'edit', school }, selection) */
  const open = (action: SchoolAction, selection: SchoolSelection) => setSession({ action, selection });

  /** Closes the school interaction and unmounts its draft. @example close() */
  const close = () => setSession(null);

  /**
   * Adds or renames the active school, reconciles the cached list, selects an added school, then closes.
   * @param name - Validated school name.
   * @example await save('Central High') // adds the school and selects it
   */
  const save = async (name: SchoolReference['name']) => {
    if (!session || session.action.type === 'delete') return;
    const { action, selection } = session;
    const savedSchool = await setSchool({ name }, action.type === 'edit' ? action.school.id : undefined);
    queryClient.setQueryData<SchoolReference[]>(referenceDataKeys.schools, current => {
      const schools = current ?? [];
      return schools.some(school => school.id === savedSchool.id)
        ? schools.map(school => school.id === savedSchool.id ? savedSchool : school)
        : [...schools, savedSchool];
    });
    if (action.type === 'add') selection.onChange(savedSchool.id);
    close();
  };

  /**
   * Deletes the confirmed school, removes it from the cached list and the selector, then closes.
   * @example await remove() // deletes the school chosen for deletion
   */
  const remove = async () => {
    if (session?.action.type !== 'delete') return;
    const { action: { school: deleted }, selection } = session;
    await deleteSchool(deleted.id);
    queryClient.setQueryData<SchoolReference[]>(referenceDataKeys.schools, current => (
      (current ?? []).filter(school => school.id !== deleted.id)
    ));
    if (selection.schoolId === deleted.id) selection.onChange('');
    close();
  };

  return { session, open, close, save, remove };
}
