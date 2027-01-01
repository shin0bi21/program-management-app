import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditEdit } from '../../../../../../../backend/src/common/contracts/audit.schemas';
import { renderWithQueryClient as render } from '../../../../../tests/queryClientTestUtils';
import AuditDashboard from './AuditDashboard';
import { getAuditEdits } from './api/audit.api';

vi.mock('./api/audit.api', () => ({ getAuditEdits: vi.fn() }));

const edits: AuditEdit[] = [
  {
    id: 'edit-2',
    action: 'edit',
    createdAt: '2026-08-19T17:00:00.000Z',
    createdBy: 'Admin User',
    changes: [
      { table: 'User', field: 'First name', old: 'Jamy', new: 'Jamie' },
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
const props = { resource: 'youth', record: { id: 'youth-1', createdAt: '2026-08-01T17:00:00.000Z' }, recordLabel: 'youth' };

describe('AuditDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuditEdits).mockResolvedValue(edits);
  });

  it('asks for a record before loading its history', () => {
    render(<AuditDashboard {...props} record={null} />);

    expect(screen.getByText('Select a youth to view history.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View history' })).toBeDisabled();
    expect(getAuditEdits).not.toHaveBeenCalled();
  });

  it('replaces the previous record while another loads', async () => {
    const { rerender } = render(<AuditDashboard {...props} />);
    await screen.findByText('Aug 19, 2026');

    vi.mocked(getAuditEdits).mockReturnValue(new Promise(() => {}));
    rerender(<AuditDashboard {...props} record={{ ...props.record, id: 'youth-2' }} />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading history…');
    expect(screen.queryByText('Aug 19, 2026')).not.toBeInTheDocument();
    expect(getAuditEdits).toHaveBeenLastCalledWith('youth', 'youth-2', { signal: expect.any(AbortSignal) });
  });

  it('recovers when history fails to load', async () => {
    vi.mocked(getAuditEdits).mockRejectedValueOnce(new Error('Offline'));
    render(<AuditDashboard {...props} />);
    expect(await screen.findByText('History unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Aug 19, 2026')).toBeInTheDocument();
  });

  it('shows 0 changes when the record has no history', async () => {
    vi.mocked(getAuditEdits).mockResolvedValue([]);
    render(<AuditDashboard {...props} />);

    expect((await screen.findByText('Changes')).nextSibling).toHaveTextContent('0');
    expect(screen.getByText('Last Changed').nextSibling).toHaveTextContent('—');
    expect(screen.getByRole('button', { name: 'View history' })).toBeDisabled();
  });

  it('shows when the record was created, its change count, and when it last changed', async () => {
    render(<AuditDashboard {...props} />);

    expect((await screen.findByText('Created')).closest('dt')!.nextSibling).toHaveTextContent('Aug 1, 2026');
    expect(screen.getByText('Changes').closest('dt')!.nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Last Changed').closest('dt')!.nextSibling).toHaveTextContent('Aug 19, 2026');
  });

  it('opens the full history from View', async () => {
    render(<AuditDashboard {...props} />);
    await screen.findByText('Changes');

    fireEvent.click(screen.getByRole('button', { name: 'View history' }));

    const modal = within(screen.getByRole('dialog', { name: 'Audit History' }));
    expect(modal.getByText('Jamie')).toBeInTheDocument();
    expect(modal.getByText('West')).toBeInTheDocument();
  });
});
