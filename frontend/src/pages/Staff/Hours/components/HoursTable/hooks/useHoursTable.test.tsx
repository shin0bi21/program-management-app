import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeHoursItem } from '../../../../../../tests/factories/hours';
import { makeStaffReference } from '../../../../../../tests/factories/staff';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import type { HoursActions } from '../../../types';
import useHoursTable from './useHoursTable';

const writable = makeStaffReference();
const row = makeHoursItem({ id: 'entry-1' });
const defaultActions: Pick<HoursActions, 'edit' | 'delete'> = {
  edit: vi.fn(),
  delete: vi.fn(),
};

describe('useHoursTable', () => {
  it('omits row actions for read-only users', () => {
    const { result } = renderHook(() => useHoursTable({
      canWrite: false,
      staff: [],
      actions: defaultActions,
    }));

    expect(result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it('builds row actions only for writable staff', () => {
    const onEdit = vi.fn<Parameters<typeof useHoursTable>[0]['actions']['edit']>();
    const onDelete = vi.fn<Parameters<typeof useHoursTable>[0]['actions']['delete']>();
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      staff: [writable],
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

  it('hides row actions for a read-only staff member in a writable table', () => {
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      staff: [{ ...writable, writable: false }],
      actions: defaultActions,
    }));

    const actionsColumn = result.current.find(column => column.id === 'actions')!;
    render(<>{renderTableCell(actionsColumn, row)}</>);

    expect(screen.queryByRole('button', { name: 'Actions for Meeting on 2026-08-19' })).not.toBeInTheDocument();
  });

});
