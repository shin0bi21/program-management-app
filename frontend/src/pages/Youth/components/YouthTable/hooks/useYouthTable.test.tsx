import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeYouthProfile } from '../../../../../tests/factories/youth';
import { renderTableCell } from '../../../../../tests/tableTestUtils';
import useYouthTable from './useYouthTable';

describe('useYouthTable', () => {
  it('omits management actions for read-only users', () => {
    const { result } = renderHook(() => useYouthTable({
      canWrite: false, actions: { editYouth: vi.fn(), addNote: vi.fn() },
    }));

    expect(result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it.each([
    { contacts: [{ id: 'contact-1', phoneNumber: '416-555-0101', type: 'parent' as const }], expected: ['416-555-0101', 'Parent'] },
    { contacts: [{ id: 'contact-1', phoneNumber: null, type: 'guardian' as const }], expected: ['—', 'Guardian'] },
    { contacts: null, expected: ['—', '—'] },
  ])('shows $expected as the primary contact and relationship', ({ contacts, expected }) => {
    const { result } = renderHook(() => useYouthTable({
      canWrite: false, actions: { editYouth: vi.fn(), addNote: vi.fn() },
    }));
    const columns = result.current.filter(column => ['contact', 'relationship'].includes(column.id ?? ''));

    expect(columns.map(column => renderTableCell(column, makeYouthProfile({ contacts })))).toEqual(expected);
  });

  it('emits the profile for editing and the youth ID for adding a note', () => {
    const profile = makeYouthProfile();
    const actions = { editYouth: vi.fn(), addNote: vi.fn() };
    const { result } = renderHook(() => useYouthTable({ canWrite: true, actions }));
    const actionColumn = result.current.find(column => column.id === 'actions')!;

    render(<>{renderTableCell(actionColumn, profile)}</>);

    const trigger = screen.getByRole('button', { name: 'More actions for Jamie Test' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit Profile' }));
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add Note' }));
    expect(actions.editYouth).toHaveBeenCalledWith(profile);
    expect(actions.addNote).toHaveBeenCalledWith(profile.id);
  });
});
