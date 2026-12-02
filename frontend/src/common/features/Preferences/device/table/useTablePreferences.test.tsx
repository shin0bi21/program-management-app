import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../tests/queryClientTestUtils';
import { setAuthData } from '../../../../../auth/storage';
import useTablePreferences from './useTablePreferences';

const defaultSorting = { key: 'name' as const, direction: 'asc' as const };
const storageKey = 'table-preferences:v1:user-1:task-preferences';

function setup(tableKeys: readonly ('name' | 'status')[] = ['name', 'status']) {
  const client = createTestQueryClient();
  return renderHook(
    ({ keys }) => useTablePreferences({ key: 'task-preferences', tableKeys: keys, defaultSorting }),
    { initialProps: { keys: tableKeys }, wrapper: createQueryClientWrapper(client) },
  );
}

describe('useTablePreferences', () => {
  beforeEach(() => {
    localStorage.clear();
    setAuthData('token', { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' });
  });
  afterEach(() => localStorage.clear());

  it('persists sorting, column widths, and hidden columns locally and scrubs obsolete columns', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      sorting: { key: 'name', direction: 'sideways' },
      columnWidths: { name: 180, status: -1, removed: 200 },
      hiddenColumns: ['status', 'removed', 42],
    }));

    const { result, rerender } = setup();
    expect(result.current).toMatchObject({
      sorting: defaultSorting,
      columnWidths: { name: 180 },
      hiddenColumns: ['status'],
    });

    act(() => {
      result.current.setSorting({ key: 'status', direction: 'desc' });
      result.current.setColumnWidths({ name: Infinity, status: 220, removed: 100 });
    });
    await waitFor(() => expect(result.current).toMatchObject({
      sorting: { key: 'status', direction: 'desc' },
      columnWidths: { status: 220 },
      hiddenColumns: ['status'],
    }));
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual({
      sorting: { key: 'status', direction: 'desc' },
      columnWidths: { status: 220 },
      hiddenColumns: ['status'],
    });

    rerender({ keys: ['name'] });
    expect(result.current).toMatchObject({
      sorting: defaultSorting,
      columnWidths: {},
      hiddenColumns: [],
    });
  });
});
