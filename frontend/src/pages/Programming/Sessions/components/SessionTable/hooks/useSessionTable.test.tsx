import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../../tests/factories/session';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import useSessionTable from './useSessionTable';

describe('useSessionTable', () => {
  it('displays start time and end time in separate columns', () => {
    const session = makeProgramSession({ startTime: '17:00', endTime: '19:30' });
    const { result } = renderHook(() => useSessionTable({
      canWrite: false,
      actions: { edit: vi.fn(), delete: vi.fn() },
    }));

    expect(result.current.some(column => column.id === 'time')).toBe(false);
    const startTimeColumn = result.current.find(column => column.id === 'startTime');
    const endTimeColumn = result.current.find(column => column.id === 'endTime');
    expect(startTimeColumn?.header).toBe('Start Time');
    expect(endTimeColumn?.header).toBe('End Time');
    expect(renderTableCell(startTimeColumn!, session)).toMatch(/5:00\s*p\.m\./);
    expect(renderTableCell(endTimeColumn!, session)).toMatch(/7:30\s*p\.m\./);
  });

  it('omits management actions for read-only users', () => {
    const { result } = renderHook(() => useSessionTable({
      canWrite: false,
      actions: { edit: vi.fn(), delete: vi.fn() },
    }));

    expect(result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it('provides Edit and Delete actions with the exact session callbacks', () => {
    const session = makeProgramSession();
    const actions = { edit: vi.fn(), delete: vi.fn() };
    const { result } = renderHook(() => useSessionTable({ canWrite: true, actions }));

    render(<>{renderTableCell(result.current.find(column => column.id === 'actions')!, session)}</>);

    const trigger = screen.getByRole('button', { name: 'More actions for Communication' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(actions.edit).toHaveBeenCalledWith(session);
    expect(actions.delete).toHaveBeenCalledWith(session);
  });
});
