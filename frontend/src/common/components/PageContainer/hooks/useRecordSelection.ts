import { useCallback, useState } from 'react';

/**
 * Keeps a page's clicked record selected across filters, views, and saves.
 * @example const selection = useRecordSelection<Lead>(); // selection.selectRecord(lead)
 */
export default function useRecordSelection<T extends { id: string }>() {
  const [selectedRecord, setSelectedRecord] = useState<T | null>(null);

  const selectRecord = useCallback((record: T | null) => setSelectedRecord(record), []);

  // Saves and deletes of other records leave the selection alone.
  const updateSelectedRecord = useCallback((record: T) => {
    setSelectedRecord(current => current?.id === record.id ? record : current);
  }, []);
  const removeSelectedRecord = useCallback((recordId: T['id']) => {
    setSelectedRecord(current => current?.id === recordId ? null : current);
  }, []);

  return { selectedRecord, selectRecord, updateSelectedRecord, removeSelectedRecord };
}
