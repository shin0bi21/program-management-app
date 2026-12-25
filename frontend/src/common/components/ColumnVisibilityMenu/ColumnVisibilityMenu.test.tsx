import type { ColumnVisibilityState } from '@tanstack/react-table';
import { useState, type ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TableColumnDef } from '../Table/Table.types';
import ColumnVisibilityMenu from './ColumnVisibilityMenu';

const columns: TableColumnDef<{ name: string; status: string }>[] = [
  { id: 'name', header: 'Name', cell: ({ row }) => row.original.name },
  { id: 'status', header: 'Status', cell: ({ row }) => row.original.status },
  { id: 'actions', header: '', cell: () => 'Actions', enableResizing: false, enableHiding: false },
];

describe('ColumnVisibilityMenu', () => {
  it('changes hideable data columns without exposing fixed action columns', () => {
    const onColumnVisibilityChange = vi.fn<ComponentProps<typeof ColumnVisibilityMenu>['onColumnVisibilityChange']>();
    render(<ColumnVisibilityMenu columns={columns} columnVisibility={{}} onColumnVisibilityChange={onColumnVisibilityChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Status' }));

    expect(onColumnVisibilityChange).toHaveBeenCalledWith({ status: false });
    expect(screen.getAllByRole('menuitemcheckbox').map(option => option.textContent)).toEqual(['Name', 'Status']);
  });

  it('treats hiding and resizing as independent column capabilities', () => {
    const fixedColumns: TableColumnDef<{ name: string }>[] = [
      { id: 'name', header: 'Name', accessorFn: row => row.name, enableResizing: false },
    ];

    render(<ColumnVisibilityMenu columns={fixedColumns} columnVisibility={{}} onColumnVisibilityChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));

    expect(screen.getByRole('menuitemcheckbox', { name: 'Name' })).toBeInTheDocument();
  });

  it('does not allow the final visible data column to be hidden', () => {
    const onColumnVisibilityChange = vi.fn<ComponentProps<typeof ColumnVisibilityMenu>['onColumnVisibilityChange']>();
    render(<ColumnVisibilityMenu columns={columns} columnVisibility={{ status: false }} onColumnVisibilityChange={onColumnVisibilityChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));

    expect(screen.getByRole('menuitemcheckbox', { name: 'Name' })).toBeDisabled();
    expect(onColumnVisibilityChange).not.toHaveBeenCalled();
  });

  it('stays open after a selection updates its controlled value', () => {
    function Harness() {
      const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({});
      return <ColumnVisibilityMenu columns={columns} columnVisibility={columnVisibility} onColumnVisibilityChange={setColumnVisibility} />;
    }

    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Status' }));

    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitemcheckbox', { name: 'Status' })).toHaveAttribute('aria-checked', 'false');
  });
});
