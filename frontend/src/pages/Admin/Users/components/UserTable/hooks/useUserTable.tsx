import { useMemo } from 'react';

import Label, { type LabelTone } from '../../../../../../common/components/Label/Label';
import ActionsMenu from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import type { TableColumnDef } from '../../../../../../common/components/Table/Table';
import { ACTIONS_COLUMN } from '../../../../../../common/components/Table/table.utils';
import { formatShortDate } from '../../../../../../common/utils/date';
import type { AccountStatus, Account, SetAccountStatusInput } from '../../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';

interface UseUserTableOptions {
  isAdmin: boolean;
  actions: {
    edit: (account: Account) => void;
    revoke: (account: Account) => void;
    setStatus: (account: Account, status: SetAccountStatusInput['status']) => void;
  };
}

/**
 * Builds account table columns and row actions for the Users table.
 * @param options - Whether the user can edit staff accounts, and the table's account callbacks.
 * @example const columns = useUserTable({ isAdmin, actions })
 */
export default function useUserTable({ isAdmin, actions }: UseUserTableOptions) {
  const { edit, revoke, setStatus } = actions;

  return useMemo<TableColumnDef<Account>[]>(() => [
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
      accessorFn: account => account.roleLabel,
    },
    {
      id: 'status',
      header: 'Status',
      size: 120,
      accessorFn: account => account.statusLabel,
      cell: ({ row }) => statusBadge(row.original.status, row.original.statusLabel),
    },
    {
      id: 'createdAt',
      header: 'Created',
      size: 150,
      accessorFn: account => formatShortDate(account.createdAt),
    },
    {
      ...ACTIONS_COLUMN,
      cell: ({ row: { original: account } }) => <ActionsMenu
        ariaLabel={`More actions for ${account.firstName} ${account.lastName}`}
        items={[
          ...(isAdmin && account.role !== 'youth'
            ? [{ id: 'edit', label: 'Edit', onClick: () => edit(account) }]
            : []),
          ...(account.status === 'invited'
            ? [{ id: 'revoke', label: 'Revoke Invite', variant: 'danger' as const, onClick: () => revoke(account) }]
            : []),
          ...(account.status === 'active'
            ? [{ id: 'deactivate', label: 'Deactivate', variant: 'danger' as const, onClick: () => setStatus(account, 'inactive') }]
            : []),
          ...(account.status === 'inactive'
            ? [{ id: 'activate', label: 'Activate', onClick: () => setStatus(account, 'active') }]
            : []),
        ]}
      />,
    },
  ], [edit, isAdmin, revoke, setStatus]);
}

function statusBadge(status: AccountStatus, label: string) {
  const tones: Record<AccountStatus, LabelTone> = {
    active: 'success',
    inactive: 'danger',
    invited: 'warning',
  };

  return <Label tone={tones[status]}>{label}</Label>;
}
