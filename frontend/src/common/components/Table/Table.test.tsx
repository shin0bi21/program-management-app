import type { ComponentProps } from 'react';
import type { CellContext } from '@tanstack/react-table';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeListQuery } from '../../../tests/factories/listQuery';
import { PageMessageContext } from '../PageMessageOverlay/pageMessageContext';
import Table from './Table';
import type { TableColumnDef, TableProps } from './Table.types';

interface Row {
  id: string;
  name: string;
}

type RowTableProps = TableProps<Row>;
type ReportPageMessage = NonNullable<ComponentProps<typeof PageMessageContext.Provider>['value']>;

const columns: TableColumnDef<Row>[] = [
  { id: 'name', header: 'Name', cell: ({ row: { original: row } }) => row.name },
  { id: 'status', header: 'Status', cell: () => 'Active' },
];

describe('Table', () => {
  it('reports refresh notices with their refresh action and query failures with retry', () => {
    const retry = vi.fn<() => void>();
    const refresh = vi.fn<() => void>();
    const reportMessage = vi.fn<ReportPageMessage>();
    render(
      <PageMessageContext.Provider value={reportMessage}>
        <Table
          label="Accounts"
          columns={columns}
          query={makeListQuery([], {
            error: 'Could not refresh accounts',
            retry,
            refreshNotice: { refreshing: false, onRefresh: refresh },
          })}
        />
      </PageMessageContext.Provider>,
    );

    expect(reportMessage).toHaveBeenLastCalledWith(expect.any(String), [
      { message: 'Could not refresh accounts', action: { label: 'Retry', onClick: retry } },
      expect.objectContaining({
        severity: 'warning',
        message: 'This table’s data is out of order.',
        action: { label: 'Refresh', onClick: refresh, disabled: false },
      }),
    ]);
  });

  it('keeps loaded rows with an explicit load-more recovery action', () => {
    const retry = vi.fn<() => void>();
    render(<Table label="Accounts" columns={columns}
      query={makeListQuery([{ id: 'one', name: 'Avery' }], { nextPageError: 'Could not load more rows', retryNextPage: retry })} />);

    expect(screen.getByText('Avery')).toBeInTheDocument();
    expect(screen.getByText('More rows unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('skips unchanged cells during selection and query-state changes', () => {
    const cell = vi.fn(({ row }: CellContext<Row, unknown>) => row.original.name);
    const stableColumns: TableColumnDef<Row>[] = [{ id: 'name', header: 'Name', cell }];
    const data = [{ id: 'one', name: 'Avery' }, { id: 'two', name: 'Blair' }, { id: 'three', name: 'Casey' }];
    const select = vi.fn<NonNullable<RowTableProps['onRowSelect']>>();
    const { rerender } = render(<Table label="Accounts" columns={stableColumns} query={makeListQuery(data)}
      onRowSelect={select} selectedKey="one" />);
    cell.mockClear();

    rerender(<Table label="Accounts" columns={stableColumns} query={makeListQuery(data, { loadingNextPage: true })}
      onRowSelect={select} selectedKey="two" />);
    expect(cell.mock.calls.map(([{ row }]) => row.original.id)).toEqual(['one', 'two']);
    cell.mockClear();

    rerender(<Table label="Accounts" columns={stableColumns} query={makeListQuery(data, { refreshing: true })}
      onRowSelect={select} selectedKey="two" />);
    expect(cell).not.toHaveBeenCalled();
  });

  it('requests ascending order first, then toggles the sorted column', () => {
    const onSortingChange = vi.fn<NonNullable<RowTableProps['onSortingChange']>>();
    const props = {
      label: 'Accounts',
      columns: [{ accessorKey: 'name', header: 'Name' }, { accessorKey: 'id', header: 'ID' }] satisfies TableColumnDef<Row>[],
      query: makeListQuery<Row>([]),
      sortableColumns: ['name', 'id'],
      onSortingChange,
    };
    const { rerender } = render(<Table {...props} sorting={{ key: 'name', direction: 'asc' }} />);

    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSortingChange).toHaveBeenLastCalledWith({ key: 'name', direction: 'desc' });

    rerender(<Table {...props} sorting={{ key: 'id', direction: 'desc' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSortingChange).toHaveBeenLastCalledWith({ key: 'name', direction: 'asc' });
  });

  it('updates visible body cells when hiding columns, while keeping actions available', () => {
    const props = {
      label: 'Accounts',
      columns: [
        ...columns,
        { id: 'actions', header: '', cell: () => 'Actions', size: 40, enableResizing: false, enableHiding: false },
      ] satisfies TableColumnDef<Row>[],
      query: makeListQuery([{ id: 'one', name: 'Avery' }]),
    };
    const { rerender } = render(<Table {...props} />);
    expect(screen.getByRole('cell', { name: 'Active' })).toBeInTheDocument();

    rerender(<Table {...props} hiddenColumnKeys={['status', 'actions']} />);

    expect(screen.queryByRole('columnheader', { name: 'Status' })).not.toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: 'Active' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('columnheader')[1]).toHaveAttribute('data-column-id', 'actions');
    expect(screen.getByText('Actions').closest('td')).toHaveAttribute('data-column-id', 'actions');
  });

  it.each([undefined, false, true])('requires table opt-in and a callback to resize (opt-in: %s)', enabled => {
    const onColumnWidthsChange = enabled === true ? undefined : vi.fn<NonNullable<RowTableProps['onColumnWidthsChange']>>();
    render(<Table label="Accounts" columns={columns} query={makeListQuery([])}
      enableColumnResizing={enabled} columnWidths={{ name: 180 }} onColumnWidthsChange={onColumnWidthsChange} />);

    expect(screen.queryByRole('button', { name: /Resize .* column/ })).not.toBeInTheDocument();
    expect(screen.getByRole('table').querySelector('col')).toHaveStyle({ width: '180px' });
  });

  it('keeps fixed columns disabled and cancels an active drag when table resizing is turned off', () => {
    const onColumnWidthsChange = vi.fn<NonNullable<RowTableProps['onColumnWidthsChange']>>();
    const props = {
      label: 'Accounts', query: makeListQuery([]), onColumnWidthsChange,
      columns: [...columns, { id: 'actions', header: '', enableResizing: false }] satisfies TableColumnDef<Row>[],
    };
    const { rerender, container } = render(<Table {...props} enableColumnResizing />);
    expect(screen.queryByRole('button', { name: 'Resize  column' })).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Resize Name column' }), { clientX: 150 });
    fireEvent.mouseMove(document, { clientX: 180 });
    expect(container.querySelector('.table-resize-guide')).toBeInTheDocument();

    rerender(<Table {...props} enableColumnResizing={false} />);
    fireEvent.mouseUp(document, { clientX: 180 });

    expect(onColumnWidthsChange).not.toHaveBeenCalled();
    expect(container.querySelector('.table-resize-guide')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Resize .* column/ })).not.toBeInTheDocument();
  });

  it('captures visible widths and preserves hidden preferences in one release callback', () => {
    const onColumnWidthsChange = vi.fn<NonNullable<RowTableProps['onColumnWidthsChange']>>();
    render(<Table label="Accounts" columns={[
      ...columns,
      { id: 'hidden', header: 'Hidden', cell: () => null },
      { id: 'actions', header: '', size: 40, enableResizing: false, cell: () => null },
    ]} query={makeListQuery([])} hiddenColumnKeys={['hidden']}
      columnWidths={{ name: 150, status: 150, hidden: 240 }} enableColumnResizing onColumnWidthsChange={onColumnWidthsChange} />);
    const headers = screen.getAllByRole('columnheader');
    vi.spyOn(headers[0], 'getBoundingClientRect').mockReturnValue({ left: 0, width: 320.25 } as DOMRect);
    vi.spyOn(headers[1], 'getBoundingClientRect').mockReturnValue({ left: 320.25, width: 280.5 } as DOMRect);

    fireEvent.mouseDown(screen.getByRole('button', { name: 'Resize Status column' }), { clientX: 600 });
    fireEvent.mouseMove(document, { clientX: 650 });
    expect(onColumnWidthsChange).not.toHaveBeenCalled();
    fireEvent.mouseUp(document, { clientX: 650 });

    expect(onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({ name: 320.25, status: 330.5, hidden: 240 });
  });

  it('stops keyboard shrinking where the table fills the viewport, ignoring hidden columns', () => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly notify: ResizeObserverCallback) {}
      observe() { this.notify([{ contentRect: { width: 400 } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() {}
    });
    const onColumnWidthsChange = vi.fn<NonNullable<RowTableProps['onColumnWidthsChange']>>();
    render(<Table label="Accounts" columns={[
      { id: 'name', header: 'Name', cell: () => null },
      { id: 'hidden', header: 'Hidden', cell: () => null },
      { id: 'actions', header: '', size: 40, enableResizing: false, cell: () => null },
    ]} query={makeListQuery([])} hiddenColumnKeys={['hidden']}
      columnWidths={{ name: 360, hidden: 250 }} enableColumnResizing onColumnWidthsChange={onColumnWidthsChange} />);

    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize Name column' }), { key: 'ArrowLeft' });

    expect(onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({ name: 360, hidden: 250 });
    vi.unstubAllGlobals();
  });

  it('does not rerender cells across three loaded pages during a drag', () => {
    const cell = vi.fn(({ row }: CellContext<Row, unknown>) => row.original.name);
    const data = Array.from({ length: 150 }, (_, index) => ({ id: String(index), name: `Row ${index}` }));
    const onColumnWidthsChange = vi.fn<NonNullable<RowTableProps['onColumnWidthsChange']>>();
    render(<Table label="Accounts" columns={[{ id: 'name', header: 'Name', cell }]}
      query={makeListQuery(data)} columnWidths={{ name: 150 }}
      enableColumnResizing onColumnWidthsChange={onColumnWidthsChange} />);
    expect(cell).toHaveBeenCalledTimes(150);
    cell.mockClear();

    fireEvent.mouseDown(screen.getByRole('button', { name: 'Resize Name column' }), { clientX: 150 });
    for (let clientX = 160; clientX <= 250; clientX += 10) fireEvent.mouseMove(document, { clientX });

    expect(cell).not.toHaveBeenCalled();
    expect(onColumnWidthsChange).not.toHaveBeenCalled();
    fireEvent.mouseUp(document, { clientX: 250 });
    expect(onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({ name: 250 });
  });

  it('keeps the header and renders a full-width row when data is empty', () => {
    render(<Table label="Accounts" columns={columns} query={makeListQuery([])} />);

    expect(screen.getByRole('table', { name: 'Accounts' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
    const emptyCell = screen.getByRole('cell', { name: 'No accounts found' });
    expect(emptyCell).toHaveAttribute('colspan', '2');
  });

  it('says no records match when filters are applied', () => {
    render(<Table label="Accounts" columns={columns} query={makeListQuery([])} filtered />);
    expect(screen.getByRole('cell', { name: 'No accounts match these filters' })).toBeInTheDocument();
  });

  it('keeps the header mounted while only the table body is loading', () => {
    render(<Table label="Accounts" columns={columns} query={makeListQuery([], { loading: true })} />);

    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading rows' })).toBeInTheDocument();
  });

  it('keeps the header and renders the shared unavailable state with retry', () => {
    const onRetry = vi.fn<() => void>();
    render(<Table
      label="Accounts"
      columns={columns}
      query={makeListQuery([], { error: 'Could not load accounts', retry: onRetry })}
    />);

    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByText('Accounts unavailable')).toBeInTheDocument();
    expect(screen.queryByText('No accounts found')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('keeps existing rows mounted and shows a sorting spinner while refreshing', () => {
    render(<Table
      label="Accounts"
      columns={columns}
      query={makeListQuery([{ id: '1', name: 'Jamie' }], { refreshing: true })}
    />);

    const existingRow = screen.getByRole('row', { name: /Jamie Active/ });
    expect(existingRow).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Updating rows' })).toBeInTheDocument();
    expect(existingRow.closest('tbody')).toHaveAttribute('inert');
    expect(screen.queryByRole('status', { name: 'Loading rows' })).not.toBeInTheDocument();
  });

  it('supports mouse and keyboard row selection', () => {
    const onSelect = vi.fn<NonNullable<RowTableProps['onRowSelect']>>();
    render(<Table label="Accounts" columns={columns} query={makeListQuery([{ id: '1', name: 'Jamie' }])} selectedKey="1" onRowSelect={onSelect} />);

    const row = screen.getByRole('row', { name: /Jamie Active/ });
    expect(row).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(row);
    fireEvent.keyDown(row, { key: 'Enter' });
    fireEvent.keyDown(row, { key: ' ' });
    expect(onSelect).toHaveBeenCalledTimes(3);
    expect(onSelect).toHaveBeenLastCalledWith({ id: '1', name: 'Jamie' });
  });

  it('wires row-key navigation to shared table selection and focus', () => {
    const onSelect = vi.fn<NonNullable<RowTableProps['onRowSelect']>>();
    render(<Table
      label="Accounts"
      columns={columns}
      query={makeListQuery([
        { id: '1', name: 'First' },
        { id: '2', name: 'Second' },
        { id: '3', name: 'Third' },
      ])}
      selectedKey="1"
      onRowSelect={onSelect}
    />);

    const first = screen.getByRole('row', { name: /First Active/ });
    const second = screen.getByRole('row', { name: /Second Active/ });
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: '2' }));
    expect(second).toHaveFocus();
  });

  it('does not select a row when an interactive control is clicked', () => {
    const onSelect = vi.fn<NonNullable<RowTableProps['onRowSelect']>>();
    const onAction = vi.fn<NonNullable<ComponentProps<'button'>['onClick']>>();
    const columnsWithAction: TableColumnDef<Row>[] = [
      ...columns,
      { id: 'action', header: '', cell: () => <button onClick={onAction}>More actions</button> },
    ];
    render(<Table label="Accounts" columns={columnsWithAction} query={makeListQuery([{ id: '1', name: 'Jamie' }])} onRowSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));

    expect(onAction).toHaveBeenCalledOnce();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('leaves keyboard events inside row controls to the control', () => {
    const onSelect = vi.fn<NonNullable<RowTableProps['onRowSelect']>>();
    const columnsWithInput: TableColumnDef<Row>[] = [
      ...columns,
      { id: 'note', header: 'Note', cell: ({ row }) => <input aria-label={`Note for ${row.original.name}`} /> },
    ];
    render(<Table label="Accounts" columns={columnsWithInput}
      query={makeListQuery([{ id: '1', name: 'First' }, { id: '2', name: 'Second' }])}
      selectedKey="1" onRowSelect={onSelect} />);
    const input = screen.getByRole('textbox', { name: 'Note for First' });
    input.focus();

    for (const key of ['Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End']) {
      expect(fireEvent.keyDown(input, { key })).toBe(true);
    }

    expect(input).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();
  });
});
