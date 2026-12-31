import { render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeHoursItem } from '../../../../../../tests/factories/hours';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import useHoursTable from './useHoursTable';

describe('useHoursTable', () => {
  it('hides row actions for a read-only entry in a writable table', () => {
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      actions: { edit: vi.fn(), delete: vi.fn() },
    }));

    const actionsColumn = result.current.find(column => column.id === 'actions')!;
    render(<>{renderTableCell(actionsColumn, makeHoursItem({ writable: false }))}</>);

    expect(screen.queryByRole('button', { name: 'Actions for Meeting on 2026-08-19' })).not.toBeInTheDocument();
  });
});
