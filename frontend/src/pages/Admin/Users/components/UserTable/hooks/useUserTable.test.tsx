import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeAccount } from '../../../../../../tests/factories/account';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import useUserTable from './useUserTable';

const account = makeAccount();

describe('useUserTable', () => {
  it.each([
    ['active administrator', account, true, ['Edit', 'Deactivate']],
    ['invited staff member', { ...account, role: 'staff' as const, status: 'invited' as const }, true, ['Edit', 'Revoke Invite']],
    ['inactive youth', { ...account, role: 'youth' as const, status: 'inactive' as const }, true, ['Activate']],
    ['active staff for a non-admin viewer', { ...account, role: 'staff' as const }, false, ['Deactivate']],
  ])('maps actions for an %s', (_scenario, value, isAdmin, labels) => {
    const actions = { edit: vi.fn(), revoke: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useUserTable({ canWrite: true, isAdmin, actions }));
    const actionsColumn = result.current.find(column => column.id === 'actions')!;

    render(<>{renderTableCell(actionsColumn, value)}</>);
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Alice Admin' }));
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(labels);
  });
});
