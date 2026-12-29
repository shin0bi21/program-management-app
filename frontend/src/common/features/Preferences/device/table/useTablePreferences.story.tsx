import { useEffect } from 'react';
import { authSession, useAuth } from '../../../../../auth/session';
import Table, { type TableColumnDef } from '../../../../components/Table/Table';
import { makeListQuery } from '../../../../../tests/factories/listQuery';
import useTablePreferences from './useTablePreferences';

interface LayoutRow {
  id: string;
  name: string;
  status: string;
  notes: string;
}

const columns: TableColumnDef<LayoutRow>[] = [
  { id: 'name', header: 'Name', size: 300, cell: ({ row }) => row.original.name },
  { id: 'status', header: 'Status', size: 220, cell: ({ row }) => row.original.status },
  { id: 'notes', header: 'Notes', size: 280, cell: ({ row }) => row.original.notes },
];
const rows: LayoutRow[] = [{ id: '1', name: 'Taylor', status: 'Active', notes: 'Follow up next week' }];

/** Signs in a story-only account, since layouts are saved per user. */
export function DeviceLocalLayout() {
  const { user } = useAuth();

  useEffect(() => {
    authSession.completeSignIn({
      user: { id: 'browser-layout-user', firstName: 'Browser', lastName: 'User', email: 'browser@example.com' },
      role: 'staff',
      permissions: [],
    });
  }, []);

  return user && <SavedLayoutTable />;
}

function SavedLayoutTable() {
  const table = useTablePreferences({
    key: 'task-preferences',
    sortKeys: ['name', 'status', 'notes'] as const,
    defaultSorting: [{ id: 'name', desc: false }],
  });

  return <div style={{ padding: 16, maxWidth: 900 }}>
    <button onClick={() => table.onColumnVisibilityChange(table.columnVisibility.status === false ? {} : { status: false })}>
      Toggle status column
    </button>
    <Table label="Device table preferences" columns={columns} query={makeListQuery(rows)} state={table} />
  </div>;
}
