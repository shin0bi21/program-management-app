import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import Table from '../../../../components/Table/Table';
import type { TableColumnDef } from '../../../../components/Table/Table.types';
import useTablePreferences from './useTablePreferences';
import { makeListQuery } from '../../../../../tests/factories/listQuery';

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

function LocalLayoutTable() {
  const table = useTablePreferences({
    key: 'task-preferences',
    tableKeys: ['name', 'status', 'notes'] as const,
    defaultSorting: [{ id: 'name', desc: false }],
  });

  return <div style={{ padding: 16, maxWidth: 900 }}>
    <button onClick={() => table.setColumnVisibility(table.columnVisibility.status === false ? {} : { status: false })}>
      Toggle status column
    </button>
    <Table label="Device table preferences" columns={columns} query={makeListQuery(rows)}
      columnVisibility={table.columnVisibility} columnSizing={table.columnSizing}
      enableColumnResizing onColumnSizingChange={table.setColumnSizing} />
  </div>;
}

export function DeviceLocalLayout() {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}><LocalLayoutTable /></QueryClientProvider>;
}
