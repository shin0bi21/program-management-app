import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useSaveQueue from './useSaveQueue';

interface Saved {
  search: string;
}

interface HookProps {
  record: string;
  write: (value: Saved) => unknown;
}

describe('useSaveQueue', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits for edits to settle and saves the newest value once', async () => {
    const write = vi.fn();
    const { result } = setup({ write });
    act(() => result.current.save(value('first')));
    await tick(50);
    act(() => result.current.save(value('second')));
    await tick(99);
    expect(write).not.toHaveBeenCalled();

    await tick(1);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(value('second'));
  });

  it('runs one save at a time and then saves the newest waiting value', async () => {
    let finish!: () => void;
    const write = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const { result } = setup({ write });
    act(() => result.current.save(value('first')));
    await tick(100);
    act(() => result.current.save(value('second')));
    act(() => result.current.save(value('third')));
    await tick(100);
    expect(write).toHaveBeenCalledTimes(1);

    await act(async () => finish());
    expect(write).toHaveBeenCalledTimes(2);
    expect(write).toHaveBeenLastCalledWith(value('third'));
  });

  it('does not shorten the wait when an earlier save finishes', async () => {
    let finish!: () => void;
    const write = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const { result } = setup({ write });
    act(() => result.current.save(value('first')));
    await tick(100);
    act(() => result.current.save(value('second')));
    await act(async () => finish());
    await tick(99);
    expect(write).toHaveBeenCalledTimes(1);

    await tick(1);
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('ignores a failure of an outdated value and reports a failure of the latest', async () => {
    let fail!: (error: Error) => void;
    const write = vi.fn().mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { fail = reject; }));
    const { result } = setup({ write });
    act(() => result.current.save(value('first')));
    await tick(100);
    act(() => result.current.save(value('second')));
    await act(async () => fail(new Error('outdated')));
    expect(result.current.saveError).toBeNull();

    write.mockRejectedValueOnce(new Error('offline'));
    await tick(100);
    expect(result.current.saveError).toBe('offline');

    act(() => result.current.save(value('third')));
    expect(result.current.saveError).toBeNull();
  });

  it('reports a write that throws', async () => {
    const write = vi.fn(() => { throw new Error('Storage full'); });
    const { result } = setup({ write });
    act(() => result.current.save(value('first')));
    await tick(100);

    expect(result.current.saveError).toBe('Storage full');
  });

  it('saves a waiting edit at once on unmount', () => {
    const write = vi.fn();
    const { result, unmount } = setup({ write });
    act(() => result.current.save(value('flushed')));
    unmount();

    expect(write).toHaveBeenCalledWith(value('flushed'));
  });

  it('saves a waiting edit through its own record when the record changes', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = setup({ record: 'first', write: first });
    act(() => result.current.save(value('first')));
    rerender({ record: 'second', write: second });
    expect(first).toHaveBeenCalledWith(value('first'));

    act(() => result.current.save(value('second')));
    await tick(100);
    expect(second).toHaveBeenCalledWith(value('second'));
  });

  it('keeps the current record’s save error when a previous record fails later', async () => {
    let failPrevious!: (error: Error) => void;
    const previous = vi.fn(() => new Promise<void>((_resolve, reject) => { failPrevious = reject; }));
    const current = vi.fn().mockRejectedValue(new Error('Current save failed'));
    const { result, rerender } = setup({ record: 'previous', write: previous });
    act(() => result.current.save(value('first')));
    await tick(100);

    rerender({ record: 'current', write: current });
    act(() => result.current.save(value('second')));
    await tick(100);
    expect(result.current.saveError).toBe('Current save failed');

    await act(async () => failPrevious(new Error('Previous save failed')));
    expect(result.current.saveError).toBe('Current save failed');
  });
});

function setup({ record = 'main', write }: Partial<HookProps> & Pick<HookProps, 'write'>) {
  return renderHook((props: HookProps) => useSaveQueue(props.record, props.write), {
    initialProps: { record, write },
  });
}

function value(search: string): Saved {
  return { search };
}

async function tick(ms = 1) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}
