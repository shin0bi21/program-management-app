import { vi } from 'vitest';

/**
 * Builds a page's record selection with its actions mocked.
 * @example makeRecordSelection(task) // the table marks this task as selected
 */
export function makeRecordSelection<T extends { id: string }>(selectedRecord: T | null) {
  return {
    selectedRecord,
    selectRecord: vi.fn(),
    updateSelectedRecord: vi.fn(),
    removeSelectedRecord: vi.fn(),
  };
}
