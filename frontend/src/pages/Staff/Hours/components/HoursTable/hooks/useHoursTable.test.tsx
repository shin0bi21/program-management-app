import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeHoursItem } from '../../../../../../tests/factories/hours';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import useHoursTable from './useHoursTable';

const row = makeHoursItem({ id: 'entry-1' });
const defaultActions = {
  edit: vi.fn(),
  delete: vi.fn(),
};

describe('useHoursTable', () => {
  it('omits row actions for read-only users', () => {
    const { result } = renderHook(() => useHoursTable({
      canWrite: false,
      actions: defaultActions,
    }));

    expect(result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it('hides row actions for a read-only entry in a writable table', () => {
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      actions: defaultActions,
    }));

    const actionsColumn = result.current.find(column => column.id === 'actions')!;
    render(<>{renderTableCell(actionsColumn, { ...row, writable: false })}</>);

    expect(screen.queryByRole('button', { name: 'Actions for Meeting on 2026-08-19' })).not.toBeInTheDocument();
  });

  it('builds row actions for writable entries', () => {
    const onEdit = vi.fn<Parameters<typeof useHoursTable>[0]['actions']['edit']>();
    const onDelete = vi.fn<Parameters<typeof useHoursTable>[0]['actions']['delete']>();
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      actions: { edit: onEdit, delete: onDelete },
    }));
    const actionsColumn = result.current.find(column => column.id === 'actions')!;
    render(<>{renderTableCell(actionsColumn, row)}</>);

    const trigger = screen.getByRole('button', { name: 'Actions for Meeting on 2026-08-19' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(onEdit).toHaveBeenCalledWith(row);
    expect(onDelete).toHaveBeenCalledWith(row);
  });

});
