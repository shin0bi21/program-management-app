import { useTable, type ColumnDef } from '@tanstack/react-table';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TableColumnDef } from './Table';
import {
  DEFAULT_COLUMN,
  TABLE_FEATURES,
  getEffectiveColumnVisibility,
  getTableColumnId,
  normalizeTableColumns,
  resolveColumnWidths,
  type AppTableFeatures,
} from './table.utils';

interface Row {
  id: string;
  name: string;
}

const columns: TableColumnDef<Row>[] = [
  { accessorKey: 'name', header: 'Name' },
  { id: 'actions', header: '', cell: () => null, enableResizing: false, enableHiding: false },
];

describe('table.utils', () => {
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
        defaultColumn: DEFAULT_COLUMN,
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

  it('keeps non-hideable columns visible', () => {
    expect(getEffectiveColumnVisibility(columns, { name: false, actions: false })).toEqual({
      name: false,
      actions: true,
    });
  });

  it('resolves stable column ids and rejects grouped columns', () => {
    expect(getTableColumnId({ id: 'name', header: 'Name' })).toBe('name');
    expect(getTableColumnId({ accessorKey: 'name', header: 'Name' })).toBe('name');

    const groupedColumn: ColumnDef<AppTableFeatures, Row> = {
      header: 'Person',
      columns: [{ accessorKey: 'name', header: 'Name' }],
    };
    expect(() => getTableColumnId(groupedColumn)).toThrow(
      'Table columns must be flat; grouped columns are not supported',
    );
  });
});
