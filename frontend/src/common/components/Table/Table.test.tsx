import type { ComponentProps } from 'react';
import type { CellContext } from '@tanstack/react-table';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeListQuery } from '../../../tests/factories/listQuery';
import PageContainer from '../PageContainer/PageContainer';
import { ApiError } from '../../../http/errors';
import Table from './Table';
import { TableInputEditor } from './components/TableInputCell/TableInputCell';
import type { TableColumnDef, TableProps } from './Table.types';

interface Row {
  id: string;
  name: string;
}

type RowTableProps = TableProps<Row>;

const columns: TableColumnDef<Row>[] = [
  { id: 'name', header: 'Name', cell: ({ row: { original: row } }) => row.name },
  { id: 'status', header: 'Status', cell: () => 'Active' },
];

describe('Table', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows retry for a refresh failure and refresh for an out-of-order warning', () => {
    const retry = vi.fn<() => void>();
    const refresh = vi.fn<() => void>();
    render(<PageContainer title="Accounts" ariaLabel="Accounts page" table={<Table
      label="Accounts"
      columns={columns}
      query={makeListQuery([{ id: 'one', name: 'Avery' }], {
        error: 'Could not refresh accounts',
        retry,
        refreshNotice: { refreshing: false, onRefresh: refresh },
      })}
    />} />);

    const alert = screen.getByRole('alert');
    expect(alert.parentElement).toHaveAttribute('data-page-messages');
    expect(alert).toHaveTextContent('Could not refresh accounts');
    expect(alert).toHaveTextContent('This table’s data is out of order.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    fireEvent.click(within(alert).getByRole('button', { name: 'Refresh' }));
    expect(retry).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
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
    const { rerender } = render(<Table {...props} sorting={[{ id: 'name', desc: false }]} />);

    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSortingChange).toHaveBeenLastCalledWith([{ id: 'name', desc: true }]);

    rerender(<Table {...props} sorting={[{ id: 'id', desc: true }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSortingChange).toHaveBeenLastCalledWith([{ id: 'name', desc: false }]);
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

    rerender(<Table {...props} columnVisibility={{ status: false, actions: false }} />);

    expect(screen.queryByRole('columnheader', { name: 'Status' })).not.toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: 'Active' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('columnheader')[1]).toHaveAttribute('data-column-id', 'actions');
    expect(screen.getByText('Actions').closest('td')).toHaveAttribute('data-column-id', 'actions');
  });

  it.each([undefined, false, true])('requires table opt-in and a callback to resize (opt-in: %s)', enabled => {
    const onColumnSizingChange = enabled === true ? undefined : vi.fn<NonNullable<RowTableProps['onColumnSizingChange']>>();
    render(<Table label="Accounts" columns={columns} query={makeListQuery([])}
      enableColumnResizing={enabled} columnSizing={{ name: 180 }} onColumnSizingChange={onColumnSizingChange} />);

    expect(screen.queryByRole('button', { name: /Resize .* column/ })).not.toBeInTheDocument();
    expect(screen.getByRole('table').querySelector('col')).toHaveStyle({ width: '180px' });
  });

  it('offers resize handles only on resizable columns', () => {
    render(<Table label="Accounts" query={makeListQuery([])} enableColumnResizing
      onColumnSizingChange={vi.fn<NonNullable<RowTableProps['onColumnSizingChange']>>()}
      columns={[...columns, { id: 'actions', header: 'Actions', enableResizing: false }]} />);

    expect(screen.getAllByRole('button', { name: /^Resize .* column$/ })).toEqual([
      screen.getByRole('button', { name: 'Resize Name column' }),
      screen.getByRole('button', { name: 'Resize Status column' }),
    ]);
  });

  it('stops keyboard shrinking where the table fills the viewport, ignoring hidden columns', () => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly notify: ResizeObserverCallback) {}
      observe() { this.notify([{ contentRect: { width: 400 } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() {}
    });
    const onColumnSizingChange = vi.fn<NonNullable<RowTableProps['onColumnSizingChange']>>();
    render(<Table label="Accounts" columns={[
      { id: 'name', header: 'Name', cell: () => null },
      { id: 'hidden', header: 'Hidden', cell: () => null },
      { id: 'actions', header: '', size: 40, enableResizing: false, cell: () => null },
    ]} query={makeListQuery([])} columnVisibility={{ hidden: false }}
      columnSizing={{ name: 360, hidden: 250 }} enableColumnResizing onColumnSizingChange={onColumnSizingChange} />);

    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize Name column' }), { key: 'ArrowLeft' });

    expect(onColumnSizingChange).toHaveBeenCalledExactlyOnceWith({ name: 360, hidden: 250 });
  });

  it('does not rerender cells across three loaded pages during a drag', () => {
    const cell = vi.fn(({ row }: CellContext<Row, unknown>) => row.original.name);
    const data = Array.from({ length: 150 }, (_, index) => ({ id: String(index), name: `Row ${index}` }));
    const onColumnSizingChange = vi.fn<NonNullable<RowTableProps['onColumnSizingChange']>>();
    render(<Table label="Accounts" columns={[{ id: 'name', header: 'Name', cell }]}
      query={makeListQuery(data)} columnSizing={{ name: 150 }}
      enableColumnResizing onColumnSizingChange={onColumnSizingChange} />);
    expect(cell).toHaveBeenCalledTimes(150);
    cell.mockClear();

    fireEvent.mouseDown(screen.getByRole('button', { name: 'Resize Name column' }), { clientX: 150 });
    for (let clientX = 160; clientX <= 250; clientX += 10) fireEvent.mouseMove(document, { clientX });

    expect(cell).not.toHaveBeenCalled();
    expect(onColumnSizingChange).not.toHaveBeenCalled();
    fireEvent.mouseUp(document, { clientX: 250 });
    expect(onColumnSizingChange).toHaveBeenCalledExactlyOnceWith({ name: 250 });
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

  it('focuses clicked cells, preserves row selection, and navigates horizontally with arrow keys', () => {
    const onSelect = vi.fn<NonNullable<RowTableProps['onRowSelect']>>();
    render(<Table
      label="Accounts"
      columns={columns}
      query={makeListQuery([
        { id: '1', name: 'First' },
        { id: '2', name: 'Second' },
      ])}
      selectedKey="1"
      onRowSelect={onSelect}
    />);

    const firstRow = screen.getByRole('row', { name: /First Active/ });
    const secondRow = screen.getByRole('row', { name: /Second Active/ });
    const firstNameCell = within(firstRow).getByRole('cell', { name: 'First' });
    const firstStatusCell = within(firstRow).getByRole('cell', { name: 'Active' });
    const secondStatusCell = within(secondRow).getByRole('cell', { name: 'Active' });

    fireEvent.click(firstNameCell);
    expect(firstNameCell).toHaveClass('focused');
    expect(onSelect).toHaveBeenLastCalledWith({ id: '1', name: 'First' });

    onSelect.mockClear();
    fireEvent.keyDown(firstRow, { key: 'ArrowRight' });
    expect(firstNameCell).not.toHaveClass('focused');
    expect(firstStatusCell).toHaveClass('focused');
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.keyDown(firstRow, { key: 'ArrowDown' });
    expect(secondStatusCell).toHaveClass('focused');
    expect(onSelect).toHaveBeenLastCalledWith({ id: '2', name: 'Second' });
  });

  it('opens a cell preview on click and promotes it to an editor on overlay click, double-click, or Enter', () => {
    const interactiveColumns: TableColumnDef<Row>[] = [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => row.original.name,
        cellInteraction: {
          overlayLabel: 'Name',
          renderPreview: ({ row }) => <div>Preview: {row.name}</div>,
          renderEditor: ({ row, cancel }) => (
            <input aria-label={`Edit ${row.name}`} defaultValue={row.name} onBlur={() => cancel()} />
          ),
        },
      },
      { id: 'status', header: 'Status', cell: () => 'Active' },
    ];
    const onSelect = vi.fn<NonNullable<RowTableProps['onRowSelect']>>();
    render(<Table
      label="Accounts"
      columns={interactiveColumns}
      query={makeListQuery([{ id: '1', name: 'First' }])}
      onRowSelect={onSelect}
    />);

    const cell = screen.getByRole('cell', { name: 'First' });
    fireEvent.click(cell);
    const dialog = screen.getByRole('dialog', { name: 'Name' });
    expect(dialog).toHaveTextContent('Preview: First');
    expect(onSelect).toHaveBeenCalledWith({ id: '1', name: 'First' });

    fireEvent.click(dialog);
    const input = screen.getByRole('textbox', { name: 'Edit First' });
    expect(input).toBeInTheDocument();

    fireEvent.blur(input);
    expect(screen.queryByRole('dialog', { name: 'Name' })).not.toBeInTheDocument();

    fireEvent.doubleClick(cell);
    const dblClickInput = screen.getByRole('textbox', { name: 'Edit First' });
    fireEvent.blur(dblClickInput);

    const row = screen.getByRole('row', { name: /First Active/ });
    row.focus();
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(screen.getByRole('textbox', { name: 'Edit First' })).toBeInTheDocument();
  });

  it('clears cell focus and closes overlays when the column is hidden', () => {
    const interactiveColumns: TableColumnDef<Row>[] = [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => row.original.name,
        cellInteraction: {
          overlayLabel: 'Name',
          renderPreview: ({ row }) => <div>Preview: {row.name}</div>,
        },
      },
      { id: 'status', header: 'Status', cell: () => 'Active' },
    ];
    const { rerender } = render(<Table
      label="Accounts"
      columns={interactiveColumns}
      query={makeListQuery([{ id: '1', name: 'First' }])}
    />);

    fireEvent.click(screen.getByRole('cell', { name: 'First' }));
    expect(screen.getByRole('dialog', { name: 'Name' })).toBeInTheDocument();

    rerender(<Table
      label="Accounts"
      columns={interactiveColumns}
      query={makeListQuery([{ id: '1', name: 'First' }])}
      columnVisibility={{ name: false }}
    />);

    expect(screen.queryByRole('dialog', { name: 'Name' })).not.toBeInTheDocument();
  });

  it('keeps an open edit overlay mounted when clicking another cell', () => {
    const interactiveColumns: TableColumnDef<Row>[] = [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => row.original.name,
        cellInteraction: {
          overlayLabel: 'Name',
          renderEditor: ({ row }) => <input aria-label={`Edit ${row.name}`} defaultValue={row.name} />,
        },
      },
      { id: 'status', header: 'Status', cell: () => 'Active' },
    ];
    render(<Table
      label="Accounts"
      columns={interactiveColumns}
      query={makeListQuery([{ id: '1', name: 'First' }, { id: '2', name: 'Second' }])}
    />);

    fireEvent.doubleClick(screen.getByRole('cell', { name: 'First' }));
    expect(screen.getByRole('textbox', { name: 'Edit First' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('cell', { name: 'Second' }));
    expect(screen.getByRole('textbox', { name: 'Edit First' })).toBeInTheDocument();
  });

  it('closes an open overlay when the table begins refreshing', () => {
    const interactiveColumns: TableColumnDef<Row>[] = [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => row.original.name,
        cellInteraction: {
          overlayLabel: 'Name',
          renderPreview: ({ row }) => <div>Preview: {row.name}</div>,
        },
      },
      { id: 'status', header: 'Status', cell: () => 'Active' },
    ];
    const data = [{ id: '1', name: 'First' }];
    const { rerender } = render(<Table
      label="Accounts"
      columns={interactiveColumns}
      query={makeListQuery(data)}
    />);

    fireEvent.click(screen.getByRole('cell', { name: 'First' }));
    expect(screen.getByRole('dialog', { name: 'Name' })).toBeInTheDocument();

    rerender(<Table
      label="Accounts"
      columns={interactiveColumns}
      query={makeListQuery(data, { refreshing: true })}
    />);
    expect(screen.queryByRole('dialog', { name: 'Name' })).not.toBeInTheDocument();
  });

  it('skips rerendering unaffected rows when moving cell focus horizontally', () => {
    const cell = vi.fn(({ row }: CellContext<Row, unknown>) => row.original.name);
    const stableColumns: TableColumnDef<Row>[] = [
      { id: 'name', header: 'Name', cell },
      { id: 'status', header: 'Status', cell: () => 'Active' },
    ];
    const data = [{ id: 'one', name: 'Avery' }, { id: 'two', name: 'Blair' }, { id: 'three', name: 'Casey' }];
    render(<Table label="Accounts" columns={stableColumns} query={makeListQuery(data)} selectedKey="one" />);

    const firstRow = screen.getByRole('row', { name: /Avery Active/ });
    fireEvent.click(within(firstRow).getByRole('cell', { name: 'Avery' }));
    cell.mockClear();

    fireEvent.keyDown(firstRow, { key: 'ArrowRight' });
    expect(cell.mock.calls.map(([{ row }]) => row.original.id)).toEqual(['one']);
  });

  it('bubbles save validation and safe error messages into the overlay', async () => {
    const save = vi.fn<() => Promise<void>>()
      .mockRejectedValueOnce(new ApiError(400, 'Invalid', [{ field: 'name', message: 'Name is required' }]))
      .mockRejectedValueOnce(new ApiError(500, 'postgres://internal boom'));
    const interactiveColumns: TableColumnDef<Row>[] = [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => row.original.name,
        cellInteraction: {
          overlayLabel: 'Name',
          renderEditor: ({ save: saveEdit, disabled }) => (
            <button disabled={disabled} onClick={() => void saveEdit(save)}>Save</button>
          ),
        },
      },
    ];
    render(<Table label="Accounts" columns={interactiveColumns} query={makeListQuery([{ id: '1', name: 'First' }])} />);

    fireEvent.doubleClick(screen.getByRole('cell', { name: 'First' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Name is required');

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to save changes. Please try again.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('postgres');
  });

  it('rerenders only the changed row when one row record is replaced in data', () => {
    const cell = vi.fn(({ row }: CellContext<Row, unknown>) => row.original.name);
    const stableColumns: TableColumnDef<Row>[] = [{ id: 'name', header: 'Name', cell }];
    const one = { id: 'one', name: 'Avery' };
    const two = { id: 'two', name: 'Blair' };
    const three = { id: 'three', name: 'Casey' };
    const { rerender } = render(<Table label="Accounts" columns={stableColumns} query={makeListQuery([one, two, three])} />);
    cell.mockClear();

    const updatedTwo = { ...two, name: 'Blair Updated' };
    rerender(<Table label="Accounts" columns={stableColumns} query={makeListQuery([one, updatedTwo, three])} />);

    expect(cell.mock.calls.map(([{ row }]) => row.original.id)).toEqual(['two']);
  });

  it('opens a read-only preview on Enter and leaves ordinary cells to normal row behavior', () => {
    const interactiveColumns: TableColumnDef<Row>[] = [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => row.original.name,
        cellInteraction: {
          overlayLabel: 'Name',
          renderPreview: ({ row }) => <div>Full: {row.name}</div>,
        },
      },
      { id: 'status', header: 'Status', cell: () => 'Active' },
    ];
    const { container } = render(
      <Table label="Accounts" columns={interactiveColumns} query={makeListQuery([{ id: '1', name: 'Avery' }])} />,
    );

    const statusCell = screen.getByRole('cell', { name: 'Active' });
    fireEvent.doubleClick(statusCell);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const row = container.querySelector('tbody tr')!;
    const nameCell = screen.getByRole('cell', { name: 'Avery' });
    fireEvent.click(nameCell);
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Name' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.keyDown(row, { key: 'Enter' });
    expect(screen.getByRole('dialog', { name: 'Name' })).toHaveTextContent('Full: Avery');
  });

  it('ignores a late save response after cancelling and opening a newer editor', async () => {
    let resolveFirst!: () => void;
    const save = vi.fn<() => Promise<void>>()
      .mockImplementationOnce(() => new Promise<void>(resolve => { resolveFirst = resolve; }));
    const interactiveColumns: TableColumnDef<Row>[] = [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => row.original.name,
        cellInteraction: {
          overlayLabel: 'Name',
          renderEditor: ({ row, save: saveEdit, cancel }) => (
            <>
              <button onClick={() => void saveEdit(save)}>Save {row.name}</button>
              <button onClick={() => cancel()}>Cancel {row.name}</button>
            </>
          ),
        },
      },
    ];
    render(<Table label="Accounts" columns={interactiveColumns} query={makeListQuery([
      { id: '1', name: 'First' },
      { id: '2', name: 'Second' },
    ])} />);

    fireEvent.doubleClick(screen.getByRole('cell', { name: 'First' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save First' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel First' }));

    fireEvent.doubleClick(screen.getByRole('cell', { name: 'Second' }));
    expect(screen.getByRole('button', { name: 'Save Second' })).toBeInTheDocument();

    resolveFirst();
    await Promise.resolve();
    expect(screen.getByRole('button', { name: 'Save Second' })).toBeInTheDocument();
  });

  it('closes a clicked preview overlay and keeps keyboard navigation working for arrow keys', () => {
    const onSelect = vi.fn<NonNullable<RowTableProps['onRowSelect']>>();
    const interactiveColumns: TableColumnDef<Row>[] = [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => row.original.name,
        cellInteraction: {
          overlayLabel: 'Name',
          renderPreview: ({ row }) => <div>Preview: {row.name}</div>,
        },
      },
      { id: 'status', header: 'Status', cell: () => 'Active' },
    ];
    render(<Table
      label="Accounts"
      columns={interactiveColumns}
      query={makeListQuery([{ id: '1', name: 'First' }, { id: '2', name: 'Second' }])}
      onRowSelect={onSelect}
    />);

    const firstRow = screen.getByRole('row', { name: /First Active/ });
    const secondRow = screen.getByRole('row', { name: /Second Active/ });
    const firstNameCell = within(firstRow).getByRole('cell', { name: 'First' });
    const firstStatusCell = within(firstRow).getByRole('cell', { name: 'Active' });

    fireEvent.click(firstNameCell);
    const dialog = screen.getByRole('dialog', { name: 'Name' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(screen.queryByRole('dialog', { name: 'Name' })).not.toBeInTheDocument();
    expect(firstStatusCell).toHaveClass('focused');
    expect(firstRow).toHaveFocus();

    fireEvent.click(firstNameCell);
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Name' }), { key: 'ArrowDown' });
    expect(screen.queryByRole('dialog', { name: 'Name' })).not.toBeInTheDocument();
    expect(secondRow).toHaveFocus();
    expect(within(secondRow).getByRole('cell', { name: 'Second' })).toHaveClass('focused');
    expect(onSelect).toHaveBeenLastCalledWith({ id: '2', name: 'Second' });
  });

  it('discards edits on Escape inside the real Table overlay without triggering blur autosave', () => {
    const onSave = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const interactiveColumns: TableColumnDef<Row>[] = [
      {
        id: 'name',
        header: 'Name',
        cell: ({ row }) => row.original.name,
        cellInteraction: {
          overlayLabel: 'Name',
          renderEditor: context => (
            <TableInputEditor
              type="text"
              context={context}
              ariaLabel="Edit name"
              value={context.row.name}
              onSave={onSave}
            />
          ),
        },
      },
    ];
    render(<Table label="Accounts" columns={interactiveColumns} query={makeListQuery([{ id: '1', name: 'Original' }])} />);

    fireEvent.doubleClick(screen.getByRole('cell', { name: 'Original' }));
    const editor = screen.getByRole('textbox', { name: 'Edit name' });
    fireEvent.change(editor, { target: { value: 'discard me' } });
    fireEvent.keyDown(editor, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Name' })).not.toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });
});
