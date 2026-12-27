import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { setAuthData } from '../../../../../auth/storage';
import useTablePreferences, { type TableSortState } from './useTablePreferences';

const defaultSorting: TableSortState<'name' | 'status'> = [{ id: 'name', desc: false }];
const storageKey = 'table-preferences:v1:user-1:task-preferences';

describe('useTablePreferences', () => {
  beforeEach(() => {
    localStorage.clear();
    setAuthData('token', { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' });
  });
  afterEach(() => localStorage.clear());

  it('persists TanStack sorting, column sizing, and visibility locally and scrubs obsolete columns', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      sorting: [{ id: 'name', desc: 'sideways' }],
      columnSizing: { name: 180, status: -1, removed: 200 },
      columnVisibility: { status: false, removed: false, name: true },
    }));

    const { result, rerender } = setup();
    expect(result.current).toMatchObject({
      sorting: defaultSorting,
      columnSizing: { name: 180 },
      columnVisibility: { status: false },
    });

    act(() => {
      result.current.onSortingChange([{ id: 'status', desc: true }]);
      result.current.onColumnSizingChange({ name: Infinity, status: 220, removed: 100 });
    });
    await waitFor(() => expect(result.current).toMatchObject({
      sortKeys: ['name', 'status'],
      sorting: [{ id: 'status', desc: true }],
      columnSizing: { status: 220 },
      columnVisibility: { status: false },
    }));
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual({
      sorting: [{ id: 'status', desc: true }],
      columnSizing: { status: 220 },
      columnVisibility: { status: false },
    });

    act(() => {
      result.current.onSortingChange(current => [{ id: current[0].id, desc: !current[0].desc }]);
      result.current.onColumnSizingChange(current => ({ ...current, name: 160 }));
    });
    await waitFor(() => expect(result.current).toMatchObject({
      sorting: [{ id: 'status', desc: false }],
      columnSizing: { name: 160, status: 220 },
    }));

    rerender({ keys: ['name'] });
    expect(result.current).toMatchObject({
      sorting: defaultSorting,
      columnSizing: {},
      columnVisibility: {},
    });
  });
});

function setup(tableKeys: readonly ('name' | 'status')[] = ['name', 'status']) {
  const client = createTestQueryClient();
  return renderHook(
    ({ keys }) => useTablePreferences({ key: 'task-preferences', tableKeys: keys, defaultSorting }),
    { initialProps: { keys: tableKeys }, wrapper: createQueryClientWrapper(client) },
  );
}
