import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeTask } from '../../../../../../tests/factories/task';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import useTaskTable from './useTaskTable';

describe('useTaskTable', () => {
  it('shows the program and formatted dates', () => {
    const task = makeTask();
    const { result } = renderHook(() => useTaskTable({
      canWrite: false,
      actions: { setStatus: vi.fn(), edit: vi.fn(), delete: vi.fn() },
    }));
    const columns = result.current.filter(column => ['program', 'startDate', 'dueDate'].includes(column.id ?? ''));

    expect(columns.map(column => renderTableCell(column, task))).toEqual(['Operations', 'Aug 10, 2026', 'Aug 12, 2026']);
  });
});
