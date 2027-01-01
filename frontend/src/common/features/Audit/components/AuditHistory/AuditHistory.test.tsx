import { render, screen, within } from '@testing-library/react';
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
      { table: 'Youth profile', field: 'Date of birth', old: null, new: '2012-06-15' },
    ],
  },
  {
    id: 'edit-1',
    action: 'create',
    createdAt: '2026-08-12T17:00:00.000Z',
    createdBy: 'Staff User',
    changes: [{ table: 'Youth profile', field: 'School', old: null, new: 'West' }],
  },
];

describe('AuditHistory', () => {
  it('lists the action, date, and staff of each save, with what every field changed from and to', () => {
    render(<AuditHistory edits={edits} />);

    const rows = within(screen.getByRole('table', { name: 'Audit history' })).getAllByRole('row').slice(1)
      .map(row => within(row).getAllByRole('cell').map(cell => cell.textContent));
    expect(rows).toEqual([
      ['Edit', 'Aug 19, 2026', 'Admin User', 'User', 'First name', 'Jamy', 'Jamie'],
      ['Youth profile', 'Date of birth', '—', 'Jun 15, 2012'],
      ['Create', 'Aug 12, 2026', 'Staff User', 'Youth profile', 'School', '—', 'West'],
    ]);
  });

  it('shows the empty message without saves', () => {
    render(<AuditHistory edits={[]} />);

    expect(screen.getByText('No history recorded.')).toBeInTheDocument();
  });
});
