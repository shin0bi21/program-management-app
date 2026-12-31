import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PreferenceKey, PreferenceValue } from '../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { createQueryClientWrapper, createTestQueryClient } from '../../../../tests/queryClientTestUtils';
import { normalizePreferences, preferenceList } from '../preferences.utils';
import { getPreference, setPreference } from './api/preferences.api';
import useAccountPreferences from './useAccountPreferences';

vi.mock('./api/preferences.api', () => ({ getPreference: vi.fn(), setPreference: vi.fn() }));
const get = vi.mocked(getPreference);
const put = vi.mocked(setPreference);

interface HookProps {
  key: PreferenceKey;
  waiting?: boolean;
}

describe('useAccountPreferences', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    get.mockReset();
    put.mockReset().mockImplementation(async (_key, value) => value);
  });
  afterEach(() => vi.useRealTimers());

  it('waits for dependencies, then restores a valid field without writing it', async () => {
    get.mockResolvedValue({ search: 'kept' });
    const { result, update } = setup({ waiting: true });
    await tick();
    expect(get).toHaveBeenCalledWith('task-preferences', { signal: expect.any(AbortSignal) });
    expect(result.current.ready).toBe(false);

    update({ waiting: false });
    await tick(100);
    expect(result.current).toMatchObject({ ready: true, value: 'kept' });
    expect(put).not.toHaveBeenCalled();
  });

  it('repairs an invalid stored field and leaves missing or failed records unwritten until edited', async () => {
    get.mockResolvedValue({ search: '  workshop  ' });
    const repaired = setup();
    await tick();
    await tick(100);
    expect(repaired.result.current.value).toBe('workshop');
    expect(put).toHaveBeenCalledWith('task-preferences', { search: 'workshop' });

    put.mockClear();
    get.mockResolvedValue(null);
    const missing = setup();
    await tick();
    await tick(100);
    expect(missing.result.current).toMatchObject({ ready: true, value: '', loadError: null });
    expect(put).not.toHaveBeenCalled();

    get.mockRejectedValue(new Error('offline'));
    const failed = setup();
    await tick();
    await tick(100);
    expect(failed.result.current).toMatchObject({ ready: true, loadError: 'offline', error: 'offline' });
    expect(put).not.toHaveBeenCalled();
  });

  it('debounces rapid edits, serializes writes per key, and keeps apply stable', async () => {
    let finishFirst!: (value: PreferenceValue) => void;
    get.mockResolvedValue({ search: 'initial', filters: { statuses: ['active'] } });
    put.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }));
    const { result, update } = setup();
    await tick();
    const initialApply = result.current.apply;

    act(() => {
      result.current.apply('first');
      result.current.apply(current => `${current}-next`);
    });
    await tick(99);
    expect(put).not.toHaveBeenCalled();

    await tick(1);
    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith('task-preferences', { search: 'first-next', filters: { statuses: ['active'] } });

    act(() => result.current.apply('second'));
    await tick(100);
    expect(put).toHaveBeenCalledTimes(1);

    await act(async () => finishFirst({ search: 'first-next', filters: { statuses: ['active'] } }));
    await tick();
    expect(put).toHaveBeenCalledTimes(2);
    expect(put).toHaveBeenLastCalledWith('task-preferences', { search: 'second', filters: { statuses: ['active'] } });

    update({ waiting: false });
    expect(result.current.apply).toBe(initialApply);
  });

  it('shares one GET and collapses simultaneous sibling slice repairs and edits into one PUT', async () => {
    get.mockResolvedValue({ search: '  workshop  ', filters: { statuses: ['active', 'retired'] } });
    const client = createTestQueryClient();
    const { result } = renderHook(() => ({
      search: useAccountPreferences({
        key: 'task-preferences',
        field: 'search',
        rule: (value: unknown) => (typeof value === 'string' ? value.trim() : ''),
      }),
      filters: useAccountPreferences({
        key: 'task-preferences',
        field: 'filters',
        rule: (value: unknown) => normalizePreferences({ statuses: preferenceList({ allowed: ['active'] }) }, value),
      }),
    }), { wrapper: createQueryClientWrapper(client) });

    await tick();
    await tick(100);
    expect(get).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith('task-preferences', { search: 'workshop', filters: { statuses: ['active'] } });
    expect(result.current.search.value).toBe('workshop');
    expect(result.current.filters.value).toEqual({ statuses: ['active'] });
  });

  it('keeps an edit made before the first load finishes', async () => {
    let finish!: (value: PreferenceValue | null) => void;
    get.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const { result } = setup();

    act(() => result.current.apply('edited'));
    await act(async () => finish({ search: 'old' }));
    await tick();
    expect(result.current.value).toBe('edited');
  });

  it('flushes waiting edits on key switch and unmount, and ignores outdated save failures', async () => {
    let failFirst!: (error: Error) => void;
    get.mockResolvedValueOnce({ search: 'tasks' }).mockResolvedValueOnce({ search: 'hours' });
    put.mockImplementationOnce(() => new Promise((_resolve, reject) => { failFirst = reject; }));
    const { result, update, unmount } = setup();
    await tick();

    act(() => result.current.apply('first'));
    await tick(100);
    act(() => result.current.apply('second'));
    await act(async () => failFirst(new Error('outdated')));
    await tick();
    expect(result.current.saveError).toBeNull();

    update({ key: 'hours-preferences' });
    await tick();
    expect(put).toHaveBeenLastCalledWith('task-preferences', { search: 'second' });
    expect(result.current).toMatchObject({ ready: true, value: 'hours' });

    put.mockRejectedValueOnce(new Error('offline'));
    act(() => result.current.apply('fail-hours'));
    await tick(100);
    // The save fails on this tick; React Query reports it on the next one.
    await tick();
    expect(result.current).toMatchObject({ error: 'offline', saveError: 'offline', loadError: null });

    put.mockResolvedValueOnce({ search: 'flushed' });
    act(() => result.current.apply('flushed'));
    unmount();
    await tick();
    expect(put).toHaveBeenLastCalledWith('hours-preferences', { search: 'flushed' });
  });
});

function setup(overrides: Partial<HookProps> = {}) {
  const initialProps: HookProps = { key: 'task-preferences', ...overrides };
  const hook = renderHook(({ key, waiting }: HookProps) => useAccountPreferences({
    key,
    field: 'search',
    waiting,
    rule: (value: unknown) => (typeof value === 'string' ? value.trim() : ''),
  }), { initialProps, wrapper: createQueryClientWrapper(createTestQueryClient()) });

  let props = initialProps;
  const update = (next: Partial<HookProps>) => {
    props = { ...props, ...next };
    hook.rerender(props);
  };
  return { ...hook, update };
}

async function tick(ms = 1) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}
