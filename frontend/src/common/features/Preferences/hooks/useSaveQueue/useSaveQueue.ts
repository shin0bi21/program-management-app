import { useCallback, useEffect, useMemo, useState } from 'react';

const SAVE_DELAY_MS = 100;

interface SaveQueue<T> {
  record: string;
  write: (value: T) => unknown;
  timer: number | null;
  latest: T | null;
  pending: T | null;
  saving: boolean;
}

/**
 * Saves one preference record through its store's write, the same way for every store.
 * Saves wait 100ms for further edits and run one at a time with the newest value. A waiting save goes out at once
 * when the record changes or the page unmounts. Only a failure of the latest edit is reported.
 * @param record - Stable identity of the record, such as its hashed query key.
 * @param write - The store's write; reports failure by throwing or returning a rejected promise.
 * @example const { save, saveError } = useSaveQueue(record, store.write)
 */
export default function useSaveQueue<T extends object>(record: string, write: (value: T) => unknown) {
  const queue = useMemo<SaveQueue<T>>(
    () => ({ record, write, timer: null, latest: null, pending: null, saving: false }),
    [record, write],
  );
  const [saveErrors, setSaveErrors] = useState<Record<string, string | null>>({});

  const setSaveError = useCallback((message: string | null) => {
    setSaveErrors(current => ({ ...current, [queue.record]: message }));
  }, [queue]);

  const flush = useCallback(async () => {
    if (queue.saving) return;
    queue.saving = true;

    while (queue.pending !== null) {
      const value = queue.pending;
      queue.pending = null;

      try {
        await queue.write(value);
        if (queue.latest === value) setSaveError(null);
      } catch (cause) {
        if (queue.latest === value) setSaveError(cause instanceof Error ? cause.message : 'Could not save preferences');
      }
    }

    queue.saving = false;
  }, [queue, setSaveError]);

  const saveWaiting = useCallback(() => {
    if (queue.timer === null) return;

    window.clearTimeout(queue.timer);
    queue.timer = null;
    queue.pending = queue.latest;
    void flush();
  }, [flush, queue]);

  const save = useCallback((value: T) => {
    setSaveError(null);
    queue.latest = value;

    if (queue.timer !== null) window.clearTimeout(queue.timer);
    queue.timer = window.setTimeout(saveWaiting, SAVE_DELAY_MS);
  }, [queue, saveWaiting, setSaveError]);

  // Cleanup sends a waiting save when the record changes or the page unmounts.
  useEffect(() => saveWaiting, [saveWaiting]);

  return { save, saveError: saveErrors[record] ?? null };
}
