import type { ComponentProps } from 'react';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TaskTable from './TaskTable';

const tableState = vi.hoisted(() => ({
  rows: [], loading: false, refreshing: false, error: null as string | null,
  hasNextPage: false, loadingNextPage: false, loadNextPage: vi.fn(),
  retry: vi.fn(),
}));
const useTaskTableData = vi.hoisted(() => vi.fn(() => tableState));
const tableMessage = vi.hoisted(() => ({ current: undefined as string | undefined }));

vi.mock('./hooks/useTaskTableData', () => ({ default: useTaskTableData }));
vi.mock('../../../../../common/components/Table/Table', () => ({
  default: ({ emptyMessage }: ComponentProps<typeof import('../../../../../common/components/Table/Table').default>) => {
    tableMessage.current = emptyMessage;
    return null;
  },
}));

const baseProps = {
  queryKey: ['tasks', 'table'] as const,
  today: '2026-08-11',
  columns: [],
  filters: { cycleIds: [], staffIds: [], programIds: [], categories: [], statuses: [], search: '' },
  preferences: {
    hiddenColumns: [],
    sorting: { key: 'dueDate' as const, direction: 'asc' as const },
    setSorting: vi.fn(),
    columnWidths: {},
    setColumnWidths: vi.fn(),
  },
  selection: {
    selectedTaskId: null,
    selectTask: vi.fn(),
  },
};

describe('TaskTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(tableState, { rows: [], loading: false, refreshing: false, error: null });
    tableMessage.current = undefined;
  });

  it('chooses the empty message from the applied filters', () => {
    const { rerender } = render(<TaskTable {...baseProps} />);
    expect(tableMessage.current).toBe('No tasks assigned');

    rerender(<TaskTable {...baseProps} filters={{ ...baseProps.filters, search: 'missing' }} />);
    expect(tableMessage.current).toBe('No tasks match these filters');
  });
});
