import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { formatShortDate } from '../../../../../common/utils/date';
import { makeLead } from '../../../../../tests/factories/lead';
import { renderTableCell } from '../../../../../tests/tableTestUtils';
import useLeadTable from './useLeadTable';

const lead = makeLead();

describe('useLeadTable', () => {
  it('shows the primary contact phone number and relationship', () => {
    const actions = { edit: vi.fn(), delete: vi.fn(), signUp: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useLeadTable({ canWrite: false, actions }));
    const columns = result.current.filter(column => ['contact', 'relationship'].includes(column.id ?? ''));

    expect(columns.map(column => renderTableCell(column, lead))).toEqual(['416-555-0142', 'Guardian']);
  });

  it.each([
    { dateOfBirth: '2012-08-19', expected: formatShortDate('2012-08-19') },
    { dateOfBirth: null, expected: '—' },
  ])('shows $expected for the birth date $dateOfBirth', ({ dateOfBirth, expected }) => {
    const actions = { edit: vi.fn(), delete: vi.fn(), signUp: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useLeadTable({ canWrite: false, actions }));
    const birthDateColumn = result.current.find(column => column.id === 'dateOfBirth')!;

    expect(renderTableCell(birthDateColumn, { ...lead, dateOfBirth })).toBe(expected);
  });

  it('omits actions for read-only users', () => {
    const actions = { edit: vi.fn(), delete: vi.fn(), signUp: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useLeadTable({ canWrite: false, actions }));

    expect(result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it('maps writable row actions and emits exact lead commands', () => {
    const actions = { edit: vi.fn(), delete: vi.fn(), signUp: vi.fn(), setStatus: vi.fn() };
    const { result } = renderHook(() => useLeadTable({ canWrite: true, actions }));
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
    const { result } = renderHook(() => useLeadTable({ canWrite: true, actions }));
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
      const { result } = renderHook(() => useLeadTable({ canWrite: true, actions }));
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
