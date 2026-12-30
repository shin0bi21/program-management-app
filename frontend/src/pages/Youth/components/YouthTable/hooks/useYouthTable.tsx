import { useMemo } from 'react';

import ActionsMenu from '../../../../../common/components/ActionsMenu/ActionsMenu';
import { formatShortDate } from '../../../../../common/utils/date';
import type { TableColumnDef } from '../../../../../common/components/Table/Table';
import { ACTIONS_COLUMN } from '../../../../../common/components/Table/table.utils';
import type { useYouthActions } from '../../../hooks/actions/useYouthActions';
import type { YouthProfile } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';

export interface UseYouthTableOptions {
  canWrite: boolean;
  actions: Pick<ReturnType<typeof useYouthActions>, 'editYouth'> & {
    addNote: (youthId: YouthProfile['id']) => void;
  };
}

/**
 * Supplies Youth table columns and the actions available to the current viewer.
 * @param options.canWrite - Whether to include the Edit Profile and Add Note actions.
 * @param options.actions - Opens the profile editor, or a new note for the youth ID.
 * @example useYouthTable({ canWrite: false, actions }) // read-only columns
 */
export default function useYouthTable({
  canWrite,
  actions: { editYouth, addNote },
}: UseYouthTableOptions) {
  return useMemo<TableColumnDef<YouthProfile>[]>(() => [
    { id: 'firstName', header: 'First Name', accessorFn: profile => profile.firstName },
    { id: 'lastName', header: 'Last Name', accessorFn: profile => profile.lastName },
    { id: 'dateOfBirth', header: 'Date of Birth', accessorFn: profile => profile.dateOfBirth ? formatShortDate(profile.dateOfBirth) : '—', size: 150 },
    { id: 'school', header: 'School', accessorFn: profile => profile.schoolName ?? '—' },
    {
      id: 'activeProgram',
      header: 'Active Program',
      accessorFn: profile => profile.activeProgram?.program ?? '—',
    },
    ...(canWrite ? [{
      ...ACTIONS_COLUMN,
      cell: ({ row: { original: profile } }) => <ActionsMenu
        ariaLabel={`More actions for ${profile.firstName} ${profile.lastName}`}
        items={[
          { id: 'edit', label: 'Edit Profile', onClick: () => editYouth(profile) },
          { id: 'add-note', label: 'Add Note', onClick: () => addNote(profile.id) },
        ]}
      />,
    } satisfies TableColumnDef<YouthProfile>] : []),
  ], [addNote, canWrite, editYouth]);
}
