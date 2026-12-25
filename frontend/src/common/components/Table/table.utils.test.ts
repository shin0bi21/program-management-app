import { useTable, type ColumnDef } from '@tanstack/react-table';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AppTableFeatures, TableColumnDef } from './Table.types';
import {
  DEFAULT_COLUMN_WIDTH,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  TABLE_FEATURES,
  normalizeTableColumns,
  resolveColumnWidths,
} from './table.utils';

interface Row {
  id: string;
  name: string;
}

describe('table.utils', () => {
  it('resolves flat column IDs and rejects grouped TanStack columns', () => {
    const valid = normalizeTableColumns<Row>([
      { id: 'name', header: 'Name' },
      { accessorKey: 'name', header: 'Name' },
    ], []);
    expect(valid.map(column => column.id)).toEqual(['name', 'name']);

    const groupedColumn: ColumnDef<AppTableFeatures, Row> = {
      header: 'Person',
      columns: [{ accessorKey: 'name', header: 'Name' }],
    };
    expect(() => normalizeTableColumns([groupedColumn as TableColumnDef<Row>], [])).toThrow(
      'Table columns must be flat; grouped columns are not supported',
    );
  });

  it('fills spare viewport space within data-column limits while keeping actions fixed', () => {
    const sizingColumns: TableColumnDef<Row>[] = [
      { id: 'name', header: 'Name', size: 150, maxSize: 200 },
      { id: 'status', header: 'Status', size: 150 },
      { id: 'actions', header: '', size: 40, enableResizing: false },
    ];
    const normalized = normalizeTableColumns(sizingColumns, []);
    const { result, rerender } = renderHook(({ viewportWidth }) => {
      const table = useTable({
        features: TABLE_FEATURES,
        data: [],
        columns: normalized,
        defaultColumn: {
          size: DEFAULT_COLUMN_WIDTH,
          minSize: MIN_COLUMN_WIDTH,
          maxSize: MAX_COLUMN_WIDTH,
        },
      });
      return resolveColumnWidths(table.getAllLeafColumns(), viewportWidth);
    }, { initialProps: { viewportWidth: 640 } });

    expect(result.current).toEqual({
      widths: { name: 200, status: 400, actions: 40 },
      totalWidth: 640,
    });
    rerender({ viewportWidth: 1200 });
    expect(result.current).toEqual({
      widths: { name: 200, status: 500, actions: 40 },
      totalWidth: 740,
    });
  });
});

// Compile-time checks for the shared flat, stable, string-header TableColumnDef contract.
const validIdColumn: TableColumnDef<Row> = { id: 'name', header: 'Name' };
const validAccessorColumn: TableColumnDef<Row> = { accessorKey: 'name', header: 'Name' };
void validIdColumn;
void validAccessorColumn;

// @ts-expect-error Nested TanStack column groups are outside the shared Table contract.
const invalidGroupedColumn: TableColumnDef<Row> = { id: 'person', header: 'Person', columns: [validIdColumn] };
void invalidGroupedColumn;

// @ts-expect-error Shared Table headers must be strings for visibility and resize labels.
const invalidFunctionalHeader: TableColumnDef<Row> = { id: 'name', header: () => 'Name' };
void invalidFunctionalHeader;

// @ts-expect-error Shared Table columns require a stable id or accessorKey.
const invalidUnidentifiedColumn: TableColumnDef<Row> = { header: 'Name' };
void invalidUnidentifiedColumn;
