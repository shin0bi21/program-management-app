import { functionalUpdate, useTable, type ColumnVisibilityState, type RowData, type Updater } from '@tanstack/react-table';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TableColumnDef } from '../../Table.types';
import { TABLE_FEATURES } from '../../table.utils';
import ColumnVisibilityMenu from './ColumnVisibilityMenu';

const columns: TableColumnDef<{ name: string; status: string }>[] = [
  { id: 'name', header: 'Name', cell: ({ row }) => row.original.name },
  { id: 'status', header: 'Status', cell: ({ row }) => row.original.status },
  { id: 'actions', header: '', cell: () => 'Actions', enableResizing: false, enableHiding: false },
];

function MenuHarness<T extends RowData>({
  columns: columnDefs,
  initialVisibility = {},
  onChange,
}: {
  columns: TableColumnDef<T>[];
  initialVisibility?: ColumnVisibilityState;
  onChange?: (visibility: ColumnVisibilityState) => void;
}) {
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>(initialVisibility);
  const handleChange = (updater: Updater<ColumnVisibilityState>) => {
    const next = functionalUpdate(updater, columnVisibility);
    setColumnVisibility(next);
    onChange?.(next);
  };
  const table = useTable({
    features: TABLE_FEATURES,
    data: [] as T[],
    columns: columnDefs,
    state: { columnVisibility },
    onColumnVisibilityChange: handleChange,
  });

  return <ColumnVisibilityMenu columns={table.getAllLeafColumns()} />;
}

describe('ColumnVisibilityMenu', () => {
  it('changes hideable data columns without exposing fixed action columns', () => {
    const onChange = vi.fn<(visibility: ColumnVisibilityState) => void>();
    render(<MenuHarness columns={columns} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Status' }));

    expect(onChange).toHaveBeenCalledWith({ status: false });
    expect(screen.getAllByRole('menuitemcheckbox').map(option => option.textContent)).toEqual(['Name', 'Status']);
  });

  it('treats hiding and resizing as independent column capabilities', () => {
    const fixedColumns: TableColumnDef<{ name: string }>[] = [
      { id: 'name', header: 'Name', accessorFn: row => row.name, enableResizing: false },
    ];

    render(<MenuHarness columns={fixedColumns} />);
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));

    expect(screen.getByRole('menuitemcheckbox', { name: 'Name' })).toBeInTheDocument();
  });

  it('does not allow the final visible hideable column to be hidden even when actions remain visible', () => {
    const onChange = vi.fn<(visibility: ColumnVisibilityState) => void>();
    render(<MenuHarness columns={columns} initialVisibility={{ status: false }} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));

    const nameOption = screen.getByRole('menuitemcheckbox', { name: 'Name' });
    expect(nameOption).toBeDisabled();
    fireEvent.click(nameOption);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('stays open after a selection updates its controlled value', () => {
    render(<MenuHarness columns={columns} />);
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Status' }));

    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitemcheckbox', { name: 'Status' })).toHaveAttribute('aria-checked', 'false');
  });
});
