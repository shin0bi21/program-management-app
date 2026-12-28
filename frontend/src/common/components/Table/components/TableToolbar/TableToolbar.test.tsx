import { useState } from 'react';
import {
  useTable,
  type ColumnVisibilityState,
  type OnChangeFn,
} from '@tanstack/react-table';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TableColumnDef } from '../../Table';
import { TABLE_FEATURES } from '../../table.utils';
import TableToolbar from './TableToolbar';

interface Row {
  name: string;
  status: string;
}

const columns: TableColumnDef<Row>[] = [
  { id: 'name', header: 'Name', cell: ({ row }) => row.original.name },
  { id: 'status', header: 'Status', cell: ({ row }) => row.original.status },
  { id: 'actions', header: '', cell: () => 'Actions', enableResizing: false, enableHiding: false },
];

function ToolbarHarness({
  initialVisibility = {},
  harnessColumns = columns,
  onVisibilityChange,
  showColumns = true,
  hasPreviousPage = false,
  hasNextPage = false,
  pagingDisabled = false,
  onPreviousPage,
  onNextPage,
}: {
  initialVisibility?: ColumnVisibilityState;
  harnessColumns?: TableColumnDef<Row>[];
  onVisibilityChange?: OnChangeFn<ColumnVisibilityState>;
  showColumns?: boolean;
  hasPreviousPage?: boolean;
  hasNextPage?: boolean;
  pagingDisabled?: boolean;
  onPreviousPage?: () => void;
  onNextPage?: () => void;
}) {
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>(initialVisibility);
  const table = useTable({
    features: TABLE_FEATURES,
    data: [],
    columns: harnessColumns,
    state: { columnVisibility },
    onColumnVisibilityChange: onVisibilityChange ?? setColumnVisibility,
  });

  return (
    <TableToolbar
      columns={showColumns ? table.getAllLeafColumns() : undefined}
      hasPreviousPage={hasPreviousPage}
      hasNextPage={hasNextPage}
      pagingDisabled={pagingDisabled}
      onPreviousPage={onPreviousPage}
      onNextPage={onNextPage}
    />
  );
}

describe('TableToolbar', () => {
  it('toggles hideable data columns without exposing non-hideable action columns', () => {
    render(<ToolbarHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    expect(screen.getAllByRole('menuitemcheckbox').map(option => option.textContent)).toEqual(['Name', 'Status']);

    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Status' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitemcheckbox', { name: 'Status' })).toHaveAttribute('aria-checked', 'false');
  });

  it('treats hiding and resizing as independent column capabilities', () => {
    render(<ToolbarHarness harnessColumns={[
      { id: 'name', header: 'Name', accessorFn: row => row.name, enableResizing: false },
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    expect(screen.getByRole('menuitemcheckbox', { name: 'Name' })).toBeInTheDocument();
  });

  it('does not allow the final visible hideable column to be hidden', () => {
    const onVisibilityChange = vi.fn<OnChangeFn<ColumnVisibilityState>>();
    render(<ToolbarHarness initialVisibility={{ status: false }} onVisibilityChange={onVisibilityChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));

    expect(screen.getByRole('menuitemcheckbox', { name: 'Name' })).toBeDisabled();
    expect(onVisibilityChange).not.toHaveBeenCalled();
  });

  it('omits the toolbar when neither arrows nor hideable columns are shown', () => {
    const { container } = render(<ToolbarHarness harnessColumns={[
      { id: 'actions', header: '', cell: () => 'Actions', enableHiding: false },
    ]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('disables cursor pagination arrows at page bounds and while paging is disabled', () => {
    const onPreviousPage = vi.fn<() => void>();
    const onNextPage = vi.fn<() => void>();
    const { rerender } = render(
      <ToolbarHarness hasPreviousPage={false} hasNextPage onPreviousPage={onPreviousPage} onNextPage={onNextPage} />,
    );

    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onNextPage).toHaveBeenCalledOnce();

    rerender(
      <ToolbarHarness hasPreviousPage hasNextPage={false} onPreviousPage={onPreviousPage} onNextPage={onNextPage} />,
    );
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPreviousPage).toHaveBeenCalledOnce();

    rerender(
      <ToolbarHarness hasPreviousPage hasNextPage pagingDisabled onPreviousPage={onPreviousPage} onNextPage={onNextPage} />,
    );
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });
});
