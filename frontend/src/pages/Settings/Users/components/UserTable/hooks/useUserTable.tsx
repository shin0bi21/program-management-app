import { useMemo } from 'react';

import Label, { type LabelTone } from '../../../../../../common/components/Label/Label';
import ActionsMenu from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import type { TableColumnDef } from '../../../../../../common/components/Table/Table.types';
import { formatShortDate } from '../../../../../../common/utils/date';
import type { AccountStatus, Account } from '../../../../../../../../backend/src/features/settings/accounts/common/contracts/account.schemas';
import { USER_ROLE_LABELS } from '../../../types';
import type useAccountActions from '../../../hooks/actions/useAccountActions';

interface UseUserTableOptions {
  canWrite: boolean;
  isAdmin: boolean;
  actions: Pick<ReturnType<typeof useAccountActions>, 'edit' | 'revoke' | 'setStatus'>;
}

/**
 * Builds account table columns and permitted row actions for the Users table.
 * @param options - Permissions and page-coordinated account actions.
 * @example const columns = useUserTable({ canWrite, isAdmin, actions })
 */
export default function useUserTable({
  canWrite,
  isAdmin,
  actions,
}: UseUserTableOptions) {
  const { edit, revoke, setStatus } = actions;

  return useMemo<TableColumnDef<Account>[]>(() => {
    const accountColumns: TableColumnDef<Account>[] = [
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
    }];
  }, [canWrite, edit, isAdmin, revoke, setStatus]);
}

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function statusLabel(status: AccountStatus) {
  const tones: Record<AccountStatus, LabelTone> = {
    active: 'success',
    inactive: 'danger',
    invited: 'warning',
  };

  return <Label tone={tones[status]}>{titleCase(status)}</Label>;
}
