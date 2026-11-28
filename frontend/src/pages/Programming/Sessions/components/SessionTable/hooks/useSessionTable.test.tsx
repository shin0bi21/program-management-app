import { render, renderHook } from '@testing-library/react';
import type { CellContext, ColumnDef } from '@tanstack/react-table';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActionItem } from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import type { Session } from '../../../../../../common/features/programming/sessions/types';
import { makeProgramSession } from '../../../../../../tests/factories/session';
import useSessionTable from './useSessionTable';

const menu = vi.hoisted<{ items: ActionItem[]; disabled: boolean }>(() => ({ items: [], disabled: false }));
vi.mock('../../../../../../common/components/ActionsMenu/ActionsMenu', () => ({
  default: ({ items, disabled = false }: { items: ActionItem[]; disabled?: boolean }) => {
    menu.items = items;
    menu.disabled = disabled;
    return <div />;
  },
}));

function renderCell(column: ColumnDef<Session>, session: Session) {
  if (typeof column.cell !== 'function') throw new Error(`Column ${column.id} has no cell renderer`);
  return column.cell({ row: { original: session } } as CellContext<Session, unknown>);
}

describe('useSessionTable', () => {
  beforeEach(() => {
    menu.items = [];
    menu.disabled = false;
    vi.clearAllMocks();
  });

  it('omits management actions for read-only users', () => {
    const { result } = renderHook(() => useSessionTable({
      canWrite: false,
      actions: { isSessionPending: () => false, edit: vi.fn(), delete: vi.fn() },
    }));

    expect(result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it('provides Edit and Delete actions with the exact session callbacks and disables pending rows', () => {
    const session = makeProgramSession();
    const actions = {
      isSessionPending: vi.fn((id: string) => id === session.id),
      edit: vi.fn(),
      delete: vi.fn(),
    };
    const { result } = renderHook(() => useSessionTable({ canWrite: true, actions }));

    render(<>{renderCell(result.current.find(column => column.id === 'actions')!, session)}</>);

    expect(menu.disabled).toBe(true);
    menu.items.forEach(item => item.onClick());
    expect(actions.edit).toHaveBeenCalledWith(session);
    expect(actions.delete).toHaveBeenCalledWith(session);
  });
});
