import type { ComponentProps } from 'react';
import { functionalUpdate, type CellContext } from '@tanstack/react-table';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeListQuery } from '../../../tests/factories/listQuery';
import Table, { type TableColumnDef } from './Table';
import { ACTIONS_COLUMN, type TABLE_FEATURES } from './table.utils';

interface Row {
  id: string;
  name: string;
}

type RowTableProps = ComponentProps<typeof Table<Row>>;
type RowTableState = NonNullable<RowTableProps['state']>;

const columns: TableColumnDef<Row>[] = [
  { id: 'name', header: 'Name', cell: ({ row: { original: row } }) => row.name },
  { id: 'status', header: 'Status', cell: () => 'Active' },
];

describe('Table', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows a spinner instead of the empty message while loading', () => {
    render(<Table label="Accounts" columns={columns} query={makeListQuery([], { loading: true })} />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading rows…');
    expect(screen.queryByText('No accounts found')).not.toBeInTheDocument();
  });

  it('says whether an empty list has no records or no matches', () => {
    const { rerender } = render(<Table label="Accounts" columns={columns} query={makeListQuery([])} />);
    expect(screen.getByRole('cell', { name: 'No accounts found' })).toBeInTheDocument();

    rerender(<Table label="Accounts" columns={columns} query={makeListQuery([])} filtered />);
    expect(screen.getByRole('cell', { name: 'No accounts match these filters' })).toBeInTheDocument();
  });

  it('replaces the empty message with a load failure and retry', () => {
    const onRetry = vi.fn<() => void>();
    render(<Table
      label="Accounts"
      columns={columns}
      query={makeListQuery([], { error: 'Could not load accounts', retry: onRetry })}
    />);

    expect(screen.getByText('Accounts unavailable')).toBeInTheDocument();
    expect(screen.queryByText('No accounts found')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('renders saved widths', () => {
    render(<Table label="Accounts" columns={columns} query={makeListQuery([])}
      state={tableState({ columnSizing: { name: 180 } })} />);

    expect(screen.getByRole('table').querySelector('col')).toHaveStyle({ width: '180px' });
  });

  it('neither sorts, resizes, nor offers column visibility without state', () => {
    render(<Table label="Accounts" columns={columns} query={makeListQuery([])} />);

    expect(screen.queryByRole('button', { name: /Resize .* column/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Name' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Columns' })).not.toBeInTheDocument();
  });

  it('offers sorting only on columns whose ids are sort keys', () => {
    render(<Table label="Accounts" columns={[
      { id: 'name', header: 'Name', accessorFn: row => row.name },
      { id: 'id', header: 'Status', accessorFn: row => row.id },
    ]} query={makeListQuery<Row>([])} state={tableState({ sortKeys: ['name'] })} />);

    expect(screen.getByRole('button', { name: 'Name' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Status' })).not.toBeInTheDocument();
  });

  it('requests ascending order first, then toggles the sorted column', () => {
    const onSortingChange = vi.fn<RowTableState['onSortingChange']>();
    const props = {
      label: 'Accounts',
      columns: [{ id: 'name', header: 'Name', accessorFn: row => row.name }, { id: 'id', header: 'ID', accessorFn: row => row.id }] satisfies TableColumnDef<Row>[],
      query: makeListQuery<Row>([]),
    };
    const sorted = (sorting: RowTableState['sorting']) => tableState({ sortKeys: ['name', 'id'], sorting, onSortingChange });
    const { rerender } = render(<Table {...props} state={sorted([{ id: 'name', desc: false }])} />);

    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(functionalUpdate(onSortingChange.mock.lastCall![0], [{ id: 'name', desc: false }])).toEqual([{ id: 'name', desc: true }]);

    rerender(<Table {...props} state={sorted([{ id: 'id', desc: true }])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(functionalUpdate(onSortingChange.mock.lastCall![0], [{ id: 'id', desc: true }])).toEqual([{ id: 'name', desc: false }]);
  });

  it('resizes a column by drag or keyboard, saving only completed changes', () => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly notify: ResizeObserverCallback) {}
      observe() { this.notify([{ contentRect: { width: 400 } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() {}
    });
    const cell = vi.fn(({ row }: CellContext<typeof TABLE_FEATURES, Row, unknown>) => row.original.name);
    const onColumnSizingChange = vi.fn<RowTableState['onColumnSizingChange']>();
    render(<Table label="Accounts" columns={[
      { id: 'name', header: 'Name', cell },
      { id: 'hidden', header: 'Hidden', cell: () => null },
      ACTIONS_COLUMN,
    ]} query={makeListQuery([{ id: '1', name: 'Avery' }])} state={tableState({
      columnVisibility: { hidden: false },
      columnSizing: { name: 360, hidden: 250 },
      onColumnSizingChange,
    })} />);
    const handle = screen.getByRole('button', { name: 'Resize Name column' });
    const press = () => fireEvent.pointerDown(handle, { clientX: 100, button: 0, isPrimary: true, pointerId: 1 });
    cell.mockClear();

    // A click or a cancelled drag saves nothing.
    press();
    fireEvent.pointerUp(document, { clientX: 100, pointerId: 1 });
    press();
    fireEvent.pointerMove(document, { clientX: 140, pointerId: 1 });
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.pointerUp(document, { clientX: 140, pointerId: 1 });
    expect(onColumnSizingChange).not.toHaveBeenCalled();

    // A drag saves once on release, keeping hidden widths and leaving cells alone.
    press();
    fireEvent.pointerMove(document, { clientX: 120, pointerId: 1 });
    expect(onColumnSizingChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(document, { clientX: 140, pointerId: 1 });
    expect(onColumnSizingChange).toHaveBeenCalledExactlyOnceWith({ name: 400, hidden: 250 });
    expect(cell).not.toHaveBeenCalled();

    // Name and the 40px actions column already fill the 400px viewport, so Name cannot shrink.
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(onColumnSizingChange).toHaveBeenLastCalledWith({ name: 360, hidden: 250 });
  });

  it('resets a column to its default width on double-click, keeping the other saved widths', () => {
    const columnSizing = { name: 360, status: 250 };
    const onColumnSizingChange = vi.fn<RowTableState['onColumnSizingChange']>();
    render(<Table label="Accounts" columns={columns} query={makeListQuery([{ id: '1', name: 'Avery' }])}
      state={tableState({ columnSizing, onColumnSizingChange })} />);

    fireEvent.doubleClick(screen.getByRole('button', { name: 'Resize Name column' }));

    expect(functionalUpdate(onColumnSizingChange.mock.lastCall![0], columnSizing)).toEqual({ status: 250 });
  });

  it('toggles data columns, but not actions, through its toolbar menu', () => {
    const onColumnVisibilityChange = vi.fn<RowTableState['onColumnVisibilityChange']>();
    render(<Table label="Accounts" columns={[...columns, ACTIONS_COLUMN]} query={makeListQuery([])}
      state={tableState({ onColumnVisibilityChange })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    expect(screen.getAllByRole('menuitemcheckbox').map(option => option.textContent)).toEqual(['Name', 'Status']);
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Status' }));

    expect(functionalUpdate(onColumnVisibilityChange.mock.lastCall![0], {})).toEqual({ status: false });
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('updates visible body cells when hiding columns, while keeping actions available', () => {
    const props = {
      label: 'Accounts',
      columns: [
        ...columns,
        { ...ACTIONS_COLUMN, cell: () => 'Actions' },
      ] satisfies TableColumnDef<Row>[],
      query: makeListQuery([{ id: 'one', name: 'Avery' }]),
    };
    const { rerender } = render(<Table {...props} />);
    expect(screen.getByRole('cell', { name: 'Active' })).toBeInTheDocument();

    rerender(<Table {...props} state={tableState({ columnVisibility: { status: false } })} />);

    expect(screen.queryByRole('columnheader', { name: 'Status' })).not.toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: 'Active' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('columnheader')[1]).toHaveAttribute('data-column-id', 'actions');
    expect(screen.getByText('Actions').closest('td')).toHaveAttribute('data-column-id', 'actions');
  });

  it('does not allow the final visible data column to be hidden', () => {
    render(<Table label="Accounts" columns={[...columns, ACTIONS_COLUMN]} query={makeListQuery([])}
      state={tableState({ columnVisibility: { status: false } })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    expect(screen.getByRole('menuitemcheckbox', { name: 'Name' })).toBeDisabled();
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

  it('selects and focuses rows with arrow, Home, and End keys, stopping at the ends', () => {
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

    const [, first, second, third] = screen.getAllByRole('row');
    const steps = [
      { from: first, key: 'ArrowDown', to: second, id: '2' },
      { from: second, key: 'End', to: third, id: '3' },
      { from: third, key: 'ArrowDown', to: third, id: '3' },
      { from: third, key: 'Home', to: first, id: '1' },
      { from: first, key: 'ArrowUp', to: first, id: '1' },
    ];
    for (const { from, key, to, id } of steps) {
      fireEvent.keyDown(from, { key });
      expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id }));
      expect(to).toHaveFocus();
    }
  });

  it('uses the selected row as the tab stop and falls back to the first row', () => {
    const query = makeListQuery([{ id: '1', name: 'First' }, { id: '2', name: 'Second' }]);
    const { rerender } = render(<Table label="Accounts" columns={columns} query={query} selectedKey="2" />);
    const [, first, second] = screen.getAllByRole('row');
    expect([first.tabIndex, second.tabIndex]).toEqual([-1, 0]);

    rerender(<Table label="Accounts" columns={columns} query={query} selectedKey="missing" />);
    expect([first.tabIndex, second.tabIndex]).toEqual([0, -1]);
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

  it('wires previous and next cursor pagination arrows in the toolbar', () => {
    const previousPage = vi.fn<() => void>();
    const nextPage = vi.fn<() => void>();
    const { rerender } = render(<Table label="Accounts" columns={columns}
      query={makeListQuery([{ id: '1', name: 'Avery' }], { hasPreviousPage: false, hasNextPage: true, previousPage, nextPage })} />);

    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(nextPage).toHaveBeenCalledOnce();

    rerender(<Table label="Accounts" columns={columns}
      query={makeListQuery([{ id: '2', name: 'Blair' }], { hasPreviousPage: true, hasNextPage: false, previousPage, nextPage })} />);
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(previousPage).toHaveBeenCalledOnce();
  });

  it('disables both paging arrows while rows are updating', () => {
    render(<Table label="Accounts" columns={columns}
      query={makeListQuery([{ id: '1', name: 'Avery' }], { hasPreviousPage: true, hasNextPage: true, refreshing: true })} />);

    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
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

  it('keeps existing rows mounted and shows a spinner while refreshing', () => {
    render(<Table
      label="Accounts"
      columns={columns}
      query={makeListQuery([{ id: '1', name: 'Jamie' }], { refreshing: true })}
    />);

    const existingRow = screen.getByRole('row', { name: /Jamie Active/ });
    expect(existingRow).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Updating rows…');
    expect(existingRow.closest('tbody')).toHaveAttribute('inert');
    expect(screen.queryByText('Loading rows…')).not.toBeInTheDocument();
  });

  it('shows retry for a refresh failure and refresh for an out-of-order warning', () => {
    const retry = vi.fn<() => void>();
    const refresh = vi.fn<() => void>();
    render(<Table
      label="Accounts"
      columns={columns}
      query={makeListQuery([{ id: 'one', name: 'Avery' }], {
        error: 'Could not refresh accounts',
        retry,
        refreshNotice: { refreshing: false, onRefresh: refresh },
      })}
    />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Could not refresh accounts');
    expect(alert).toHaveTextContent('This table’s data is out of order.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    fireEvent.click(within(alert).getByRole('button', { name: 'Refresh' }));
    expect(retry).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('skips unchanged cells during selection and query-state changes', () => {
    const cell = vi.fn(({ row }: CellContext<typeof TABLE_FEATURES, Row, unknown>) => row.original.name);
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
});

/**
 * Builds table state with no sorting, widths, or hidden columns unless overridden.
 * @example tableState({ sortKeys: ['name'] })
 */
function tableState(overrides: Partial<RowTableState> = {}): RowTableState {
  return {
    sortKeys: [],
    sorting: [],
    onSortingChange: vi.fn(),
    columnSizing: {},
    onColumnSizingChange: vi.fn(),
    columnVisibility: {},
    onColumnVisibilityChange: vi.fn(),
    ...overrides,
  };
}
