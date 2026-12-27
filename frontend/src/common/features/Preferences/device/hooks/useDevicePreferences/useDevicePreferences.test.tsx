import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../../../tests/queryClientTestUtils';
import { setAuthData } from '../../../../../../auth/storage';
import useDevicePreferences, { type TableSortState } from './useDevicePreferences';

type SortKey = 'name' | 'status';

const defaultSorting: TableSortState<SortKey> = [{ id: 'name', desc: false }];
const storageKey = 'device-preferences:v1:user-1:task-preferences';

describe('useDevicePreferences', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    setAuthData('token', { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' });
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('keeps view and table settings in one record for the page', async () => {
    const { result } = setup();
    act(() => {
      result.current.setView('table');
      result.current.table.onSortingChange([{ id: 'status', desc: true }]);
      result.current.table.onColumnVisibilityChange({ notes: false });
    });
    await tick(100);

    expect(stored()).toEqual({
      view: 'table',
      sorting: [{ id: 'status', desc: true }],
      columnSizing: {},
      columnVisibility: { notes: false },
    });
  });

  it('repairs invalid saved values and saves the clean record back', async () => {
    store({
      view: 'list',
      sorting: [{ id: 'name', desc: 'sideways' }],
      columnSizing: { name: 180, status: -1 },
      columnVisibility: { status: false, name: true },
    });

    const { result } = setup();
    expect(result.current.view).toBe('calendar');
    expect(result.current.table).toMatchObject({
      sorting: defaultSorting, columnSizing: { name: 180 }, columnVisibility: { status: false },
    });
    await tick(100);
    expect(stored()).toEqual({
      view: 'calendar', sorting: defaultSorting, columnSizing: { name: 180 }, columnVisibility: { status: false },
    });
  });

  it('keeps widths and hidden state for columns that are not sort keys', async () => {
    store({ view: 'table', sorting: defaultSorting, columnSizing: { notes: 200 }, columnVisibility: { notes: false } });

    const { result } = setup();
    expect(result.current.table).toMatchObject({ columnSizing: { notes: 200 }, columnVisibility: { notes: false } });

    act(() => result.current.table.onColumnSizingChange({ notes: 240, name: Infinity }));
    await tick(100);
    expect(stored()).toMatchObject({ columnSizing: { notes: 240 }, columnVisibility: { notes: false } });
  });

  it('falls back to the default sort for a key the server no longer sorts by', () => {
    const { result, rerender } = setup();
    act(() => result.current.table.onSortingChange([{ id: 'status', desc: true }]));
    expect(result.current.table.sorting).toEqual([{ id: 'status', desc: true }]);

    rerender({ sortKeys: ['name'] });
    expect(result.current.table.sorting).toEqual(defaultSorting);
  });

  it('applies TanStack functional updaters to sorting and column sizing', () => {
    const { result } = setup();
    act(() => {
      result.current.table.onSortingChange(current => [{ id: current[0].id, desc: !current[0].desc }]);
      result.current.table.onColumnSizingChange(current => ({ ...current, name: 220 }));
    });

    expect(result.current.table.sorting).toEqual([{ id: 'name', desc: true }]);
    expect(result.current.table.columnSizing).toEqual({ name: 220 });
  });

  it('gives Table the sort keys it marks as sortable', () => {
    expect(setup().result.current.table.sortKeys).toEqual(['name', 'status']);
  });
});

function setup() {
  const client = createTestQueryClient();
  return renderHook(
    ({ sortKeys }: { sortKeys: readonly SortKey[] }) => useDevicePreferences({
      key: 'task-preferences', sortKeys, defaultSorting, defaultView: 'calendar',
    }),
    { initialProps: { sortKeys: ['name', 'status'] as readonly SortKey[] }, wrapper: createQueryClientWrapper(client) },
  );
}

function store(value: unknown) {
  localStorage.setItem(storageKey, JSON.stringify(value));
}

function stored(): unknown {
  return JSON.parse(localStorage.getItem(storageKey)!);
}

async function tick(ms = 1) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}
