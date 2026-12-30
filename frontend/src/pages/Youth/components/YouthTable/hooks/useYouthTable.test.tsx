import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeYouthProfile } from '../../../../../tests/factories/youth';
import { renderTableCell } from '../../../../../tests/tableTestUtils';
import useYouthTable from './useYouthTable';

describe('useYouthTable', () => {
  it('omits management actions for read-only users', () => {
    const { result } = renderHook(() => useYouthTable({
      canWrite: false, onEdit: vi.fn(), onAddNote: vi.fn(),
    }));

    expect(result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it('emits the profile for editing and the youth ID for adding a note', () => {
    const profile = makeYouthProfile();
    const onEdit = vi.fn<Parameters<typeof useYouthTable>[0]['onEdit']>();
    const onAddNote = vi.fn<Parameters<typeof useYouthTable>[0]['onAddNote']>();
    const { result } = renderHook(() => useYouthTable({ canWrite: true, onEdit, onAddNote }));
    const actionColumn = result.current.find(column => column.id === 'actions')!;

    render(<>{renderTableCell(actionColumn, profile)}</>);

    const trigger = screen.getByRole('button', { name: 'More actions for Jamie Test' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit Profile' }));
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add Note' }));
    expect(onEdit).toHaveBeenCalledWith(profile);
    expect(onAddNote).toHaveBeenCalledWith(profile.id);
  });
});
