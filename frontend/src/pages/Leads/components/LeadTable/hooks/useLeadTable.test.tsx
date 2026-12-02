import type { ComponentProps } from 'react';
import { render, renderHook } from '@testing-library/react';
import type { CellContext, ColumnDef } from '@tanstack/react-table';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActionItem } from '../../../../../common/components/ActionsMenu/ActionsMenu';
import type { Lead } from '../../../types';
import useLeadTable from './useLeadTable';

const menu = vi.hoisted<{ items: ActionItem[] }>(() => ({ items: [] }));

vi.mock('../../../../../common/components/ActionsMenu/ActionsMenu', () => ({
  default: ({ items }: ComponentProps<typeof import('../../../../../common/components/ActionsMenu/ActionsMenu').default>) => {
    menu.items = items;
    return <div data-testid="lead-actions" />;
  },
}));

const lead: Lead = {
  id: 'lead-1', origin: 'external', submittedByRole: 'parent', convertedYouthId: null,
  youthFirstName: 'Avery', youthLastName: 'Outreach', age: 14, dateOfBirth: `${new Date().getFullYear() - 14}-01-01`, school: 'Test School',
  recommendedProgramId: 'program-1', recommendedProgram: 'Future Ready',
  contactPhoneNumber: '416-555-0142', contactRelationship: 'guardian',
  discoverySource: 'community_outreach', notes: null, status: 'new',
  statusUpdatedAt: '2026-08-01T12:00:00.000Z', createdAt: '2026-08-01T12:00:00.000Z',
};

/**
 * Renders the column's cell for a supplied lead fixture.
 * @param column - Column with a function cell renderer.
 * @param value - Row passed to that renderer.
 * @example renderCell(actionsColumn, lead) // action menu for this lead
 */
function renderCell(column: ColumnDef<Lead>, value: Lead) {
  if (typeof column.cell !== 'function') throw new Error(`Column ${column.id} has no cell renderer`);
  return column.cell({ row: { original: value } } as CellContext<Lead, unknown>);
}

describe('useLeadTable', () => {
  beforeEach(() => {
    menu.items = [];
    vi.clearAllMocks();
  });

  it('owns origin-specific data columns without actions for read-only users', () => {
    const actions = { edit: vi.fn(), delete: vi.fn(), signUp: vi.fn(), setStatus: vi.fn() };
    const external = renderHook(() => useLeadTable({ origin: 'external', canWrite: false, actions }));
    const internal = renderHook(() => useLeadTable({ origin: 'internal', canWrite: false, actions }));

    expect(external.result.current.some(column => column.id === 'submittedByRole')).toBe(true);
    expect(internal.result.current.some(column => column.id === 'submittedByRole')).toBe(false);
    expect(external.result.current.some(column => column.id === 'actions')).toBe(false);
    expect(internal.result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it('maps writable row actions and emits exact lead commands', () => {
    const actions = { edit: vi.fn(), delete: vi.fn(), signUp: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useLeadTable({ origin: 'external', canWrite: true, actions }));
    const actionsColumn = result.current.find(column => column.id === 'actions')!;

    render(<>{renderCell(actionsColumn, lead)}</>);

    menu.items.find(item => item.id === 'edit')!.onClick();
    menu.items.find(item => item.id === 'delete')!.onClick();
    menu.items.find(item => item.id === 'sign-up')!.onClick();
    menu.items.find(item => item.id === 'contacted')!.onClick();
    expect(actions.edit).toHaveBeenCalledWith(lead);
    expect(actions.delete).toHaveBeenCalledWith(lead);
    expect(actions.signUp).toHaveBeenCalledWith(lead);
    expect(actions.setStatus).toHaveBeenCalledWith(lead, 'contacted');
  });

  it.each([
    { ...lead, status: 'signed_up' as const, convertedYouthId: 'youth-1' },
    { ...lead, convertedYouthId: 'youth-1' },
  ])('offers only intake editing for converted lead $id with status $status', converted => {
    const actions = { edit: vi.fn(), delete: vi.fn(), signUp: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useLeadTable({ origin: 'external', canWrite: true, actions }));
    const actionsColumn = result.current.find(column => column.id === 'actions')!;

    render(<>{renderCell(actionsColumn, converted)}</>);

    expect(menu.items.map(item => item.id)).toEqual(['edit']);
    menu.items[0].onClick();
    expect(actions.edit).toHaveBeenCalledWith(converted);
  });

  it.each(['new', 'contacted', 'eligible', 'ineligible', 'deferred', 'closed'] as const)(
    'does not offer Mark New for a %s lead',
    status => {
      const actions = { edit: vi.fn(), delete: vi.fn(), signUp: vi.fn(), setStatus: vi.fn() };
      const { result } = renderHook(() => useLeadTable({ origin: 'external', canWrite: true, actions }));
      const actionsColumn = result.current.find(column => column.id === 'actions')!;

      render(<>{renderCell(actionsColumn, { ...lead, status })}</>);

      expect(menu.items.some(item => item.id === 'new')).toBe(false);
      expect(menu.items.some(item => item.id === status)).toBe(false);
    },
  );
});
