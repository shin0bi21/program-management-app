import { useMemo } from 'react';
import type { CellContext } from '@tanstack/react-table';

import StatusLabel from '../../../../../../common/components/StatusLabel/StatusLabel';
import ActionsMenu from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import type { TableColumnDef } from '../../../../../../common/components/Table/Table.types';
import type { Session } from '../../../../../../common/features/programming/sessions/types';
import type { SessionActions } from '../../../types';
import { formatSessionTime } from '../../../utils/sessionSchedule';
import { formatShortDate } from '../../../../../../common/utils/date';
import SessionTypeLabel from '../../SessionTypeLabel/SessionTypeLabel';

interface SessionTableOptions {
  canWrite: boolean;
  actions: Pick<SessionActions, 'isSessionPending' | 'edit' | 'delete'>;
}

/**
 * Builds session columns using saved dates and clock times, with permitted write actions.
 * @param options - Write capability and page-owned edit/delete/pending actions.
 * @example useSessionTable({ canWrite: false, actions })
 */
export default function useSessionTable({
  canWrite,
  actions,
}: SessionTableOptions): TableColumnDef<Session>[] {
  const { isSessionPending, edit, delete: remove } = actions;

  return useMemo<TableColumnDef<Session>[]>(() => [
    { id: 'program', header: 'Program', accessorFn: session => session.program },
    { id: 'cycle', header: 'Cycle', accessorFn: session => session.cycle },
    { id: 'title', header: 'Title', accessorFn: session => session.title },
    {
      id: 'date', header: 'Date', size: 135,
      accessorFn: session => formatShortDate(session.date),
    },
    {
      id: 'time',
      header: 'Time',
      size: 165,
      accessorFn: session => `${formatSessionTime(session.startTime)} – ${formatSessionTime(session.endTime)}`,
    },
    {
      id: 'type',
      header: 'Type',
      size: 135,
      accessorFn: session => session.sessionType,
      cell: ({ row: { original: session } }) => <SessionTypeLabel name={session.sessionType} />,
    },
    {
      id: 'status',
      header: 'Status',
      size: 110,
      accessorFn: session => session.state,
      cell: ({ row: { original: session } }) => <StatusLabel status={session.state} label={session.state.charAt(0).toUpperCase() + session.state.slice(1)} />,
    },
    ...(canWrite ? [{
      id: 'actions',
      size: 40,
      enableResizing: false,
      enableHiding: false,
      header: '',
      cell: ({ row: { original: session } }: CellContext<Session, unknown>) => <ActionsMenu
        ariaLabel={`More actions for ${session.title}`}
        disabled={isSessionPending(session.id)}
        items={[
          { id: 'edit', label: 'Edit', onClick: () => edit(session) },
          { id: 'delete', label: 'Delete', variant: 'danger' as const, onClick: () => remove(session) },
        ]}
      />,
    }] : []),
  ], [canWrite, edit, isSessionPending, remove]);
}
