import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearAuthData, setAuthData } from '../../../../../auth/storage';
import useTablePreferences, { type TableSortState } from './useTablePreferences';

type SortKey = 'name' | 'status';

const defaultSorting: TableSortState<SortKey> = [{ id: 'name', desc: false }];
const storageKey = 'device-preferences:v1:user-1:table:task-preferences';

describe('useTablePreferences', () => {
  beforeEach(() => {
    localStorage.clear();
    setAuthData('token', { id: 'user-1', firstName: 'Test', lastName: 'User', email: 'test@example.com' });
  });
  afterEach(() => {
    localStorage.clear();
    clearAuthData();
  });

  it('persists sorting, column sizing, and column visibility under the table scope', () => {
    const { result } = setup();
    act(() => {
      result.current.onSortingChange([{ id: 'status', desc: true }]);
      result.current.onColumnVisibilityChange({ notes: false });
    });

    expect(stored()).toEqual({
      sorting: [{ id: 'status', desc: true }],
      columnSizing: {},
      columnVisibility: { notes: false },
    });
  });

  it('repairs invalid saved table values and writes the clean record back', () => {
    store({
      sorting: [{ id: 'name', desc: 'sideways' }],
      columnSizing: { name: 180, status: -1 },
      columnVisibility: { status: false, name: true },
    });

    const { result } = setup();
    expect(result.current).toMatchObject({
      sorting: defaultSorting, columnSizing: { name: 180 }, columnVisibility: { status: false },
    });
    expect(stored()).toEqual({
      sorting: defaultSorting, columnSizing: { name: 180 }, columnVisibility: { status: false },
    });
  });

  it('keeps widths and hidden state for columns that are not sort keys', () => {
    store({ sorting: defaultSorting, columnSizing: { notes: 200 }, columnVisibility: { notes: false } });

    const { result } = setup();
    expect(result.current).toMatchObject({ columnSizing: { notes: 200 }, columnVisibility: { notes: false } });

    act(() => result.current.onColumnSizingChange({ notes: 240, name: Infinity }));
    expect(stored()).toMatchObject({ columnSizing: { notes: 240 }, columnVisibility: { notes: false } });
  });

  it('falls back to the default sort for a key the server no longer sorts by', () => {
    const { result, rerender } = setup();
    act(() => result.current.onSortingChange([{ id: 'status', desc: true }]));
    expect(result.current.sorting).toEqual([{ id: 'status', desc: true }]);

    rerender({ sortKeys: ['name'] });
    expect(result.current.sorting).toEqual(defaultSorting);
  });

  it('applies TanStack functional updaters and exposes sortKeys for Table', () => {
    const { result } = setup();
    act(() => {
      result.current.onSortingChange(current => [{ id: current[0].id, desc: !current[0].desc }]);
      result.current.onColumnSizingChange(current => ({ ...current, name: 220 }));
    });

    expect(result.current).toMatchObject({
      sortKeys: ['name', 'status'],
      sorting: [{ id: 'name', desc: true }],
      columnSizing: { name: 220 },
    });
  });
});

function setup() {
  return renderHook(
    ({ sortKeys }: { sortKeys: readonly SortKey[] }) => useTablePreferences({
      key: 'task-preferences', sortKeys, defaultSorting,
    }),
    { initialProps: { sortKeys: ['name', 'status'] as readonly SortKey[] } },
  );
}

function store(value: unknown) {
  localStorage.setItem(storageKey, JSON.stringify(value));
}

function stored(): unknown {
  return JSON.parse(localStorage.getItem(storageKey)!);
}
