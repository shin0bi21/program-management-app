import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import useRecordSelection from './useRecordSelection';

const record = { id: 'record-1', name: 'Avery' };
const saved = { ...record, name: 'Updated' };

it('keeps the clicked record, then updates or removes only that record', () => {
  const { result } = renderHook(() => useRecordSelection<typeof record>());
  expect(result.current.selectedRecord).toBeNull();

  act(() => result.current.selectRecord(record));
  expect(result.current.selectedRecord).toBe(record);

  act(() => result.current.updateSelectedRecord({ ...record, id: 'record-2' }));
  expect(result.current.selectedRecord).toBe(record);
  act(() => result.current.updateSelectedRecord(saved));
  expect(result.current.selectedRecord).toBe(saved);

  act(() => result.current.removeSelectedRecord('record-2'));
  expect(result.current.selectedRecord).toBe(saved);
  act(() => result.current.removeSelectedRecord(record.id));
  expect(result.current.selectedRecord).toBeNull();
});
