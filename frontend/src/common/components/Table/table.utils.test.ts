import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TableColumnDef } from './Table';
import {
  ACTIONS_COLUMN,
  DEFAULT_COLUMN,
  resolveColumnWidths,
} from './table.utils';

interface Row {
  id: string;
  name: string;
}

describe('table.utils', () => {
  it('fills spare viewport space within data-column limits while keeping actions fixed', () => {
    const columns: TableColumnDef<Row>[] = [
      { id: 'name', header: 'Name', size: 150, maxSize: 200 },
      { id: 'status', header: 'Status', size: 150 },
      ACTIONS_COLUMN,
    ];
    const { result, rerender } = renderHook(({ viewportWidth }) => {
      const table = useReactTable({
        data: [],
        columns,
        defaultColumn: DEFAULT_COLUMN,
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
});
