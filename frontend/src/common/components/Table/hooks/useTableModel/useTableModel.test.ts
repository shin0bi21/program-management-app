import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import useTableModel from './useTableModel';
import type { TableColumnDef } from '../../Table.types';

interface Row {
  id: string;
  name: string;
}

const columns: TableColumnDef<Row>[] = [
  { accessorKey: 'name', header: 'Name' },
  { id: 'actions', header: '', cell: () => null, enableResizing: false, enableHiding: false },
];

describe('useTableModel', () => {
  it('fills spare viewport space within data-column limits while keeping actions fixed', () => {
    const sizingColumns: TableColumnDef<Row>[] = [
      { id: 'name', header: 'Name', size: 150, maxSize: 200 },
      { id: 'status', header: 'Status', size: 150 },
      { id: 'actions', header: '', size: 40, enableResizing: false },
    ];
    const { result, rerender } = renderHook(({ viewportWidth }) => useTableModel({
      wrapperRef: { current: null }, data: [], columns: sizingColumns, hiddenColumnKeys: [],
      sortableColumns: [], columnWidths: {}, viewportWidth,
    }), { initialProps: { viewportWidth: 640 } });

    expect(result.current.resolvedColumnWidths).toEqual({ name: 200, status: 400, actions: 40 });
    rerender({ viewportWidth: 1200 });
    expect(result.current.resolvedColumnWidths).toEqual({ name: 200, status: 500, actions: 40 });
    expect(result.current.totalWidth).toBe(740);
  });

  it('fills unused viewport space when restored widths are too small', () => {
    const { result } = renderHook(() => useTableModel({
      wrapperRef: { current: null }, data: [], columns, hiddenColumnKeys: [],
      sortableColumns: [], columnWidths: { name: 180 }, viewportWidth: 400,
    }));

    expect(result.current.resolvedColumnWidths).toEqual({ name: 360, actions: 40 });
    expect(result.current.totalWidth).toBe(400);
  });
});
