import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AuditEdit } from '../../../../../../../backend/src/common/contracts/audit.schemas';
import AuditHistory from './AuditHistory';

const edits: AuditEdit[] = [
  {
    id: 'edit-2',
    action: 'edit',
    createdAt: '2026-08-19T17:00:00.000Z',
    createdBy: 'Admin User',
    changes: [
      { table: 'User', field: 'First name', old: 'Jamy', new: 'Jamie' },
      { table: 'User', field: 'Last name', old: 'Tset', new: 'Test' },
      { table: 'Youth Profile', field: 'Date of birth', old: null, new: '2012-06-15' },
    ],
  },
  {
    id: 'edit-1',
    action: 'create',
    createdAt: '2026-08-12T17:00:00.000Z',
    createdBy: 'Staff User',
    changes: [{ table: 'Youth Profile', field: 'School', old: null, new: 'West' }],
  },
];

describe('AuditHistory', () => {
  it('shows who made each save and when, with what changed in each table', () => {
    render(<AuditHistory edits={edits} />);

    const [edited, created] = within(screen.getByRole('list', { name: 'Audit history' })).getAllByRole('listitem');

    expect(within(edited).getByRole('heading', { name: 'Edit' }).parentElement).toHaveTextContent('Admin User · Aug 19, 20263 changes');
    expect(shownChanges(edited, 'User')).toEqual([['First name', 'Jamy', 'Jamie'], ['Last name', 'Tset', 'Test']]);
    expect(shownChanges(edited, 'Youth Profile')).toEqual([['Date of birth', '—', 'Jun 15, 2012']]);
    expect(within(created).getByRole('heading', { name: 'Create' }).parentElement).toHaveTextContent('Staff User · Aug 12, 20261 change');
    fireEvent.click(within(created).getByText('Create'));
    expect(shownChanges(created, 'Youth Profile')).toEqual([['School', 'West']]);
  });

  it('starts with only the newest save open', () => {
    render(<AuditHistory edits={edits} />);

    expect(screen.getByText('First name')).toBeVisible();
    expect(screen.getByText('School')).not.toBeVisible();
  });

  it('shows the empty message without saves', () => {
    render(<AuditHistory edits={[]} />);

    expect(screen.getByText('No history recorded.')).toBeInTheDocument();
  });
});

/** Reads what a save changed in one table, without the column headers. @example shownChanges(card, 'User') // [['First name', 'Jamy', 'Jamie']] */
function shownChanges(card: HTMLElement, table: string) {
  return within(within(card).getByRole('table', { name: `Table: ${table}` })).getAllByRole('row').slice(1)
    .map(row => within(row).getAllByRole('cell').map(cell => cell.textContent));
}
