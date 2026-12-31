import { useMemo } from 'react';

import ActionsMenu from '../../../../../common/components/ActionsMenu/ActionsMenu';
import { formatShortDate } from '../../../../../common/utils/date';
import type { TableColumnDef } from '../../../../../common/components/Table/Table';
import { ACTIONS_COLUMN } from '../../../../../common/components/Table/table.utils';
import type { YouthProfile } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';

interface UseYouthTableOptions {
  canWrite: boolean;
  actions: {
    editYouth: (profile: YouthProfile) => void;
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
    { id: 'contact', header: 'Primary Contact', accessorFn: profile => profile.contacts?.[0]?.phoneNumber || '—' },
    { id: 'relationship', header: 'Relationship', accessorFn: formatRelationship },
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

/**
 * Names the primary contact's relationship to the youth, or shows a dash when there is no contact.
 * @example formatRelationship(profile) // 'Parent'
 */
function formatRelationship({ contacts }: YouthProfile) {
  const type = contacts?.[0]?.type;
  return type ? `${type[0].toUpperCase()}${type.slice(1)}` : '—';
}
