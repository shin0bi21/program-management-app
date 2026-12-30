import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderTableCell } from '../../../../../tests/tableTestUtils';
import type { Lead } from '../../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import useLeadTable from './useLeadTable';

const lead: Lead = {
  id: 'lead-1', origin: 'external', submittedByRole: 'parent', convertedYouthId: null,
  youthFirstName: 'Avery', youthLastName: 'Outreach', age: 14, dateOfBirth: `${new Date().getFullYear() - 14}-01-01`, school: 'Test School',
  recommendedProgramId: 'program-1', recommendedProgram: 'Future Ready',
  contactPhoneNumber: '416-555-0142', contactRelationship: 'guardian',
  discoverySource: 'community_outreach', notes: null, status: 'new',
  statusUpdatedAt: '2026-08-01T12:00:00.000Z', createdAt: '2026-08-01T12:00:00.000Z',
};

describe('useLeadTable', () => {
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

    render(<>{renderTableCell(actionsColumn, lead)}</>);

    chooseAction('Edit');
    chooseAction('Delete');
    chooseAction('Sign Up');
    chooseAction('Mark Contacted');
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

    render(<>{renderTableCell(actionsColumn, converted)}</>);

    openMenu();
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Edit']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(actions.edit).toHaveBeenCalledWith(converted);
  });

  it.each([
    ['new', ['Mark Contacted', 'Mark Eligible', 'Mark Ineligible', 'Mark Deferred', 'Mark Closed']],
    ['closed', ['Mark Contacted', 'Mark Eligible', 'Mark Ineligible', 'Mark Deferred']],
  ] as const)(
    'offers a %s lead every status it can move to',
    (status, labels) => {
      const actions = { edit: vi.fn(), delete: vi.fn(), signUp: vi.fn(), setStatus: vi.fn() };
      const { result } = renderHook(() => useLeadTable({ origin: 'external', canWrite: true, actions }));
      const actionsColumn = result.current.find(column => column.id === 'actions')!;

      render(<>{renderTableCell(actionsColumn, { ...lead, status })}</>);

      openMenu();
      expect(screen.getAllByRole('menuitem', { name: /^Mark / }).map(item => item.textContent)).toEqual(labels);
    },
  );
});

/**
 * Opens the lead's row menu and clicks one of its actions.
 * @param label - Visible action name.
 * @example chooseAction('Edit')
 */
function chooseAction(label: string) {
  openMenu();
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
}

/** Opens the rendered lead's row menu. @example openMenu() // its actions are on screen */
function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Avery Outreach' }));
}
