import type { ComponentProps } from 'react';
import { render, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActionItem } from '../../../../../common/components/ActionsMenu/ActionsMenu';
import { makeYouthProfile } from '../../../../../tests/factories/youth';
import { renderTableCell } from '../../../../../tests/tableTestUtils';
import useYouthTable from './useYouthTable';

const menu = vi.hoisted<{ items: ActionItem[] }>(() => ({ items: [] }));
vi.mock('../../../../../common/components/ActionsMenu/ActionsMenu', () => ({
  default: ({ items }: ComponentProps<typeof import('../../../../../common/components/ActionsMenu/ActionsMenu').default>) => {
    menu.items = items;
    return <div />;
  },
}));

describe('useYouthTable', () => {
  beforeEach(() => {
    menu.items = [];
    vi.clearAllMocks();
  });

  it('omits management actions for read-only users', () => {
    const { result } = renderHook(() => useYouthTable({
      canWrite: false, onEdit: vi.fn(), onAddNote: vi.fn(),
    }));

    expect(result.current.columns.some(column => column.id === 'actions')).toBe(false);
  });


  it('emits the profile for editing and the youth ID for adding a note', () => {
    const profile = makeYouthProfile();
    const onEdit = vi.fn<Parameters<typeof useYouthTable>[0]['onEdit']>();
    const onAddNote = vi.fn<Parameters<typeof useYouthTable>[0]['onAddNote']>();
    const { result } = renderHook(() => useYouthTable({ canWrite: true, onEdit, onAddNote }));
    const actionColumn = result.current.columns.find(column => column.id === 'actions')!;

    render(<>{renderTableCell(actionColumn, profile)}</>);
    menu.items.find(item => item.id === 'edit')!.onClick();
    menu.items.find(item => item.id === 'add-note')!.onClick();
    expect(onEdit).toHaveBeenCalledWith(profile);
    expect(onAddNote).toHaveBeenCalledWith(profile.id);
  });
});
