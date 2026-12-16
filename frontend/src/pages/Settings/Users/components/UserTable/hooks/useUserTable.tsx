import { useMemo, type ReactElement } from 'react';

import Label, { type LabelTone } from '../../../../../../common/components/Label/Label';
import ActionsMenu from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import type { TableColumnDef } from '../../../../../../common/components/Table/Table.types';
import { formatShortDate } from '../../../../../../common/utils/date';
import { USER_ROLE_LABELS, type EditableUserStatus, type User, type UserStatus } from '../../../types';

interface UseUserTableOptions {
  canWrite: boolean;
  isAdmin: boolean;
  onEdit: (account: User) => void;
  onRevoke: (account: User) => void;
  onSetStatus: (account: User, status: EditableUserStatus) => void;
}

/**
 * Builds account table columns and permitted row actions for the Users table.
 * @param options - Permissions and row action handlers.
 * @example const columns = useUserTable({ canWrite, isAdmin, onEdit, onRevoke, onSetStatus })
 */
export default function useUserTable({
  canWrite,
  isAdmin,
  onEdit,
  onRevoke,
  onSetStatus,
}: UseUserTableOptions): TableColumnDef<User>[] {
  return useMemo<TableColumnDef<User>[]>(() => {
    const accountColumns: TableColumnDef<User>[] = [
      {
        id: 'name',
        header: 'Name',
        accessorFn: account => `${account.firstName} ${account.lastName}`,
      },
      { id: 'email', header: 'Email', accessorFn: account => account.email },
      {
        id: 'role',
        header: 'Role',
        size: 110,
        accessorFn: account => USER_ROLE_LABELS[account.role],
      },
      {
        id: 'status',
        header: 'Status',
        size: 120,
        accessorFn: account => account.status,
        cell: ({ row }) => statusLabel(row.original.status),
      },
      {
        id: 'createdAt',
        header: 'Created',
        size: 150,
        accessorFn: account => formatShortDate(account.createdAt),
      },
    ];

    if (!canWrite) return accountColumns;

    return [...accountColumns, {
      id: 'actions',
      size: 40,
      enableResizing: false,
      enableHiding: false,
      header: '',
      cell: ({ row: { original: account } }) => <ActionsMenu
        ariaLabel={`More actions for ${account.firstName} ${account.lastName}`}
        items={[
          ...(isAdmin && account.role !== 'youth'
            ? [{ id: 'edit', label: 'Edit', onClick: () => onEdit(account) }]
            : []),
          ...(account.status === 'invited'
            ? [{ id: 'revoke', label: 'Revoke Invite', variant: 'danger' as const, onClick: () => onRevoke(account) }]
            : []),
          ...(account.status === 'active'
            ? [{ id: 'deactivate', label: 'Deactivate', variant: 'danger' as const, onClick: () => onSetStatus(account, 'inactive') }]
            : []),
          ...(account.status === 'inactive'
            ? [{ id: 'activate', label: 'Activate', onClick: () => onSetStatus(account, 'active') }]
            : []),
        ]}
      />,
    }];
  }, [canWrite, isAdmin, onEdit, onRevoke, onSetStatus]);
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function statusLabel(status: UserStatus): ReactElement {
  const tones: Record<UserStatus, LabelTone> = {
    active: 'positive',
    inactive: 'negative',
    invited: 'attention',
  };

  return <Label tone={tones[status]}>{titleCase(status)}</Label>;
}
