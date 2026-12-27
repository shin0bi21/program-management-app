import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClientWrapper, createTestQueryClient } from '../../../tests/queryClientTestUtils';
import usePreferences, { type PreferenceStore } from './usePreferences';

interface HookProps {
  store: PreferenceStore;
  available?: readonly string[];
  waiting?: boolean;
}

describe('usePreferences', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits for dependencies, then restores a valid record without writing it', async () => {
    const store = asyncStore({ search: 'kept', ids: ['a'] });
    const { result, update } = setup({ store, waiting: true });
    await tick();
    expect(store.read).toHaveBeenCalled();
    expect(result.current.ready).toBe(false);

    update({ waiting: false });
    await tick(100);
    expect(result.current.ready).toBe(true);
    expect(result.current.preferences).toEqual({ search: 'kept', ids: ['a'] });
    expect(store.write).not.toHaveBeenCalled();
  });

  it('saves a repaired record back to the store once', async () => {
    const store = asyncStore({ search: ' kept ', ids: ['a', 3] });
    const { result } = setup({ store });
    await tick();
    await tick(100);

    expect(result.current.preferences).toEqual({ search: 'kept', ids: ['a'] });
    expect(store.write).toHaveBeenCalledTimes(1);
    expect(store.write).toHaveBeenCalledWith({ search: 'kept', ids: ['a'] });
  });

  it('uses defaults for a missing record and writes nothing until edited', async () => {
    const store = asyncStore(null);
    const { result } = setup({ store });
    await tick();
    await tick(100);
    expect(result.current).toMatchObject({ ready: true, preferences: { search: '', ids: [] } });
    expect(store.write).not.toHaveBeenCalled();

    act(() => result.current.applyPreferences({ search: 'edited' }));
    await tick(100);
    expect(store.write).toHaveBeenCalledWith({ search: 'edited', ids: [] });
  });

  it('uses defaults and reports a failed load without writing', async () => {
    const store = { ...asyncStore(null), read: vi.fn(() => Promise.reject(new Error('offline'))) };
    const { result } = setup({ store });
    await tick();
    await tick(100);

    expect(result.current).toMatchObject({
      ready: true, preferences: { search: '', ids: [] }, loadError: 'offline', error: 'offline',
    });
    expect(store.write).not.toHaveBeenCalled();
  });

  it('merges rapid patches against the latest value and saves once', async () => {
    const store = asyncStore({ search: '', ids: ['a'] });
    const { result } = setup({ store });
    await tick();

    act(() => {
      result.current.applyPreferences({ search: 'first' });
      result.current.applyPreferences(current => ({ ids: [...current.ids, 'b'] }));
    });
    expect(result.current.preferences).toEqual({ search: 'first', ids: ['a', 'b'] });
    await tick(100);
    expect(store.write).toHaveBeenCalledTimes(1);
    expect(store.write).toHaveBeenCalledWith({ search: 'first', ids: ['a', 'b'] });
  });

  it('cleans the latest record when choices become known, keeping sibling edits', async () => {
    const store = asyncStore({ search: '', ids: ['a', 'removed'] });
    const { result, update } = setup({ store });
    await tick();
    expect(result.current.preferences.ids).toEqual(['a', 'removed']);

    act(() => result.current.applyPreferences({ search: 'kept' }));
    update({ available: ['a'] });
    expect(result.current.preferences).toEqual({ search: 'kept', ids: ['a'] });
    await tick(100);
    expect(store.write).toHaveBeenLastCalledWith({ search: 'kept', ids: ['a'] });
  });

  it('does not restore a selection cleared before choices are known', async () => {
    const store = asyncStore({ search: '', ids: ['a'] });
    const { result, update } = setup({ store });
    await tick();

    act(() => result.current.applyPreferences({ ids: [] }));
    update({ available: ['a'] });
    expect(result.current.preferences.ids).toEqual([]);
  });

  it('keeps an edit made before the first load finishes', async () => {
    let finish!: (value: unknown) => void;
    const store = asyncStore(new Promise(resolve => { finish = resolve; }));
    const { result } = setup({ store });

    act(() => result.current.applyPreferences({ search: 'edited' }));
    await act(async () => finish({ search: 'old', ids: [] }));
    expect(result.current.preferences.search).toBe('edited');
  });

  it('restores a synchronous record on the first render', () => {
    const store = syncStore(() => ({ search: 'kept', ids: [] }));
    const { result } = setup({ store });

    expect(result.current.ready).toBe(true);
    expect(result.current.preferences).toEqual({ search: 'kept', ids: [] });
  });

  it('reloads a record changed outside the page', async () => {
    let stored: unknown = { search: 'first', ids: [] };
    const store = syncStore(() => stored);
    const { result } = setup({ store });

    stored = { search: 'second', ids: [] };
    act(() => store.reload());
    await tick();
    expect(result.current.preferences.search).toBe('second');
  });

  it('keeps in-memory edits when a synchronous store cannot be read', () => {
    const store = syncStore(() => { throw new Error('Storage blocked'); });
    const { result } = setup({ store });
    expect(result.current.preferences).toEqual({ search: '', ids: [] });

    act(() => result.current.applyPreferences({ search: 'memory' }));
    act(() => store.reload());
    expect(result.current.preferences.search).toBe('memory');
  });

  it('reports a failed save of the latest edit', async () => {
    const store = { ...asyncStore(null), write: vi.fn(() => Promise.reject(new Error('offline'))) };
    const { result } = setup({ store });
    await tick();

    act(() => result.current.applyPreferences({ search: 'edited' }));
    await tick(100);
    expect(result.current).toMatchObject({ error: 'offline', saveError: 'offline', loadError: null });
  });

  it('restores again when the store switches to another record', async () => {
    const { result, update } = setup({ store: asyncStore({ search: 'first', ids: [] }) });
    await tick();
    expect(result.current.ready).toBe(true);

    let finish!: (value: unknown) => void;
    update({ store: asyncStore(new Promise(resolve => { finish = resolve; }), 'other') });
    expect(result.current.ready).toBe(false);
    await act(async () => finish({ search: 'second', ids: [] }));
    await tick();
    expect(result.current).toMatchObject({ ready: true, preferences: { search: 'second', ids: [] } });
  });
});

function setup(initialProps: HookProps) {
  const client = createTestQueryClient();
  const hook = renderHook(({ store, available, waiting }: HookProps) => usePreferences({
    store,
    waiting,
    rules: {
      search: (value: unknown) => (typeof value === 'string' ? value.trim() : ''),
      ids: (value: unknown) => (Array.isArray(value)
        ? value.filter((id): id is string => typeof id === 'string' && (!available || available.includes(id)))
        : []),
    },
  }), { initialProps, wrapper: createQueryClientWrapper(client) });

  let props = initialProps;
  const update = (next: Partial<HookProps>) => {
    props = { ...props, ...next };
    hook.rerender(props);
  };
  return { ...hook, update };
}

function asyncStore(stored: unknown, key = 'main') {
  return {
    queryKey: ['test-preference', key],
    read: vi.fn(() => Promise.resolve(stored)),
    synchronous: false,
    write: vi.fn(),
  } satisfies PreferenceStore;
}

function syncStore(read: () => unknown) {
  let reload = () => {};
  const store = {
    queryKey: ['test-preference', 'sync'],
    read,
    synchronous: true,
    write: vi.fn(),
    subscribe: (next: () => void) => {
      reload = next;
      return () => {};
    },
  } satisfies PreferenceStore;
  return { ...store, reload: () => reload() };
}

async function tick(ms = 1) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}
