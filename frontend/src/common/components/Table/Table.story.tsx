import { useState, type ComponentProps } from 'react';
import type { ColumnSizingState, ColumnVisibilityState } from '@tanstack/react-table';
import Table, { type TableColumnDef } from './Table';
import { ACTIONS_COLUMN } from './table.utils';
import PageContainer from '../PageContainer/PageContainer';
import { makeListQuery } from '../../../tests/factories/listQuery';

interface StoryRow {
  id: string;
  name: string;
  status: string;
  notes: string;
}

const columns: TableColumnDef<StoryRow>[] = [
  { id: 'name', header: 'Name', size: 300, cell: ({ row: { original: row } }) => row.name, enableResizing: true },
  { id: 'status', header: 'Status', size: 260, cell: ({ row: { original: row } }) => row.status, enableResizing: true },
  { id: 'notes', header: 'Notes', size: 520, cell: ({ row: { original: row } }) => row.notes, enableResizing: true },
];

/**
 * Shows two people in a table laid out by the page shell.
 * @example <PageRows />
 */
export function PageRows() {
  return <PageContainer title="People" ariaLabel="People page"
    table={<Table label="Page table" columns={columns} query={makeListQuery(makeRows(1, 2))} />} />;
}

/**
 * Shows initial table loading in a fixed-height area, then replaces it with two people.
 * @example Finish loading removes the spinner without changing the table area's height.
 */
export function InitialLoading() {
  const [loaded, setLoaded] = useState(false);
  return <div className="page-container" style={{ height: 480, display: 'flex', flexDirection: 'column' }}>
    <button onClick={() => setLoaded(true)}>Finish loading</button>
    <div style={{ flex: 1, minHeight: 0 }} role="region" aria-label="Loading table area">
      <Table label="Loading example" columns={columns.slice(0, 1)}
        query={makeListQuery(loaded ? makeRows(1, 2) : [], { loading: !loaded })} />
    </div>
  </div>;
}

const resizeColumns: TableColumnDef<StoryRow>[] = [
  { id: 'name', header: 'Name', size: 180, cell: ({ row }) => row.original.name },
  { id: 'status', header: 'Status', size: 180, cell: ({ row }) => row.original.status },
  { id: 'notes', header: 'Notes', size: 280, cell: ({ row }) => row.original.notes },
  { ...ACTIONS_COLUMN, cell: () => '…' },
];
const resizeRows = makeRows(1, 100);

/**
 * Displays a resizable table with controls for narrowing its area and hiding Notes.
 * @example A completed resize increments the commit count once and displays the saved widths.
 */
export function ResizePreview() {
  const [commits, setCommits] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const state = useStoryTableState({ notes: 280 }, () => setCommits(value => value + 1));

  return <div style={{ padding: 24, width: narrow ? 540 : 820 }}>
    <button onClick={() => setNarrow(value => !value)}>Toggle viewport width</button>
    <button onClick={() => state.onColumnVisibilityChange(state.columnVisibility.notes === false ? {} : { notes: false })}>Toggle notes</button>
    <div style={{ height: 320 }}>
      <Table label="Resize preview table" columns={resizeColumns} query={makeListQuery(resizeRows)}
        selectedKey="1" state={state} />
    </div>
    <output data-testid="resize-commits">{commits}</output>
    <output data-testid="saved-widths">{JSON.stringify(state.columnSizing)}</output>
  </div>;
}

/**
 * Holds table state in the story component, as any caller of Table would; React's state setters already accept
 * TanStack's value-or-updater changes. Stories show no sortable headers.
 * @param initialSizing - Starting column widths in CSS pixels.
 * @param onResize - Called once for each committed resize.
 * @example const state = useStoryTableState({ notes: 280 })
 */
function useStoryTableState(initialSizing: ColumnSizingState = {}, onResize?: () => void) {
  const [columnSizing, setColumnSizing] = useState(initialSizing);
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({});
  const state: NonNullable<ComponentProps<typeof Table<StoryRow>>['state']> = {
    sortKeys: [],
    sorting: [],
    onSortingChange: () => {},
    columnSizing,
    onColumnSizingChange: updater => {
      onResize?.();
      setColumnSizing(updater);
    },
    columnVisibility,
    onColumnVisibilityChange: setColumnVisibility,
  };

  return state;
}

/**
 * Creates consecutive people with alternating Active/Pending statuses and numbered notes.
 * @param start - Positive whole number used for the first person's ID and name.
 * @param count - Non-negative whole number of people to create.
 * @example makeRows(1, 2) creates Person 1 (Active) and Person 2 (Pending).
 */
function makeRows(start: number, count: number): StoryRow[] {
  return Array.from({ length: count }, (_, index) => {
    const number = start + index;

    return {
      id: String(number),
      name: `Person ${number}`,
      status: number % 2 ? 'Active' : 'Pending',
      notes: `Notes for row ${number}`,
    };
  });
}
