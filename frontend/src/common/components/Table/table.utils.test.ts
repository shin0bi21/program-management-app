import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TableColumnDef } from './Table.types';
import {
  getEffectiveColumnVisibility,
  getMinimumResizeWidth,
  normalizeTableColumns,
  resolveColumnWidths,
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
      const table = useReactTable({
        data: [],
        columns: normalized,
        getCoreRowModel: getCoreRowModel(),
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

  it('keeps non-hideable columns visible and computes minimum resize widths against viewport', () => {
    expect(getEffectiveColumnVisibility(columns, { name: false, actions: false })).toEqual({
      name: false,
      actions: true,
    });
    expect(getMinimumResizeWidth(columns, {}, 400, 'name', { name: 180 })).toBe(360);
  });
});
