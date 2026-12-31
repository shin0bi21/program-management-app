import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../tests/factories/session';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { deleteSession } from '../../api/sessions.api';
import type { SessionModalProps } from '../SessionModal/SessionModal';
import { getSessionTableData } from './api/sessionTable.api';
import SessionTable from './SessionTable';

const sessionModal = vi.hoisted(() => ({ props: null as SessionModalProps | null }));

// The form and its save belong to SessionModal's own tests.
vi.mock('../SessionModal/SessionModal', () => ({
  default: (props: SessionModalProps) => {
    sessionModal.props = props;
    return null;
  },
}));
vi.mock('./api/sessionTable.api', () => ({ getSessionTableData: vi.fn() }));
vi.mock('../../api/sessions.api', () => ({ deleteSession: vi.fn() }));

const session = makeProgramSession();
const filters: SessionFilters = {
  search: 'Comm', programIds: ['program-1'], cycleIds: ['cycle-1'], sessionTypes: ['Regular'], statuses: ['upcoming'],
};
const tableProps = {
  queryKey: ['sessions'],
  filters,
  preferences: makeTablePreferences('date', true),
  canWrite: true,
  selection: {
    selectedProgramId: 'program-1', selectedSessionId: session.id,
    selectSession: vi.fn(), syncSelectedSession: vi.fn(), removeSelectedSession: vi.fn(),
  },
};

describe('SessionTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionModal.props = null;
    vi.mocked(getSessionTableData).mockResolvedValue({ rows: [session], nextCursor: null });
  });

  it('waits for restored preferences, then requests sessions with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<SessionTable {...tableProps} ready={false} />);
    expect(getSessionTableData).not.toHaveBeenCalled();

    rerender(<SessionTable {...tableProps} />);

    expect(await screen.findByText('Communication')).toBeInTheDocument();
    expect(getSessionTableData).toHaveBeenCalledExactlyOnceWith(
      { ...filters, sort: 'date', direction: 'desc' },
      { signal: expect.any(AbortSignal) },
    );
  });

  it('marks the selected session and selects the clicked row', async () => {
    renderWithQueryClient(<SessionTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Communication/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectSession).toHaveBeenCalledExactlyOnceWith(session);
  });

  it('offers no way to add or change sessions to read-only users', async () => {
    renderWithQueryClient(<SessionTable {...tableProps} canWrite={false} />);

    await screen.findByText('Communication');
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions for Communication' })).not.toBeInTheDocument();
  });

  it('starts a new session in the selected program and reloads the table once it is saved', async () => {
    await renderLoadedTable();

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(sessionModal.props!.context).toEqual({ programId: 'program-1' });
    act(() => sessionModal.props!.onSaved(makeProgramSession({ id: 'session-2' })));

    await waitFor(() => expect(getSessionTableData).toHaveBeenCalledTimes(2));
  });

  it('updates the row and selection after an edit without reloading the table', async () => {
    const saved = { ...session, title: 'Updated' };
    const { rosterReloads } = await renderLoadedTable();

    chooseAction('Edit');
    expect(sessionModal.props!.session).toEqual(session);
    act(() => sessionModal.props!.onSaved(saved));

    expect(await screen.findByRole('row', { name: /Updated/ })).toBeInTheDocument();
    expect(tableProps.selection.syncSelectedSession).toHaveBeenCalledExactlyOnceWith(saved);
    expect(rosterReloads()).toBe(false);
    expect(getSessionTableData).toHaveBeenCalledOnce();
  });

  it('keeps the row in place, warns about the order and reloads the roster when an edit changes the date', async () => {
    const earlier = makeProgramSession({ id: 'session-2', title: 'Teamwork', date: '2026-08-09' });
    vi.mocked(getSessionTableData).mockResolvedValue({ rows: [session, earlier], nextCursor: null });
    const { rosterReloads } = await renderLoadedTable();

    chooseAction('Edit');
    act(() => sessionModal.props!.onSaved({ ...session, date: '2026-08-08' }));

    expect(await screen.findByText('This table’s data is out of order.')).toBeInTheDocument();
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Communication');
    expect(rosterReloads()).toBe(true);
    expect(getSessionTableData).toHaveBeenCalledOnce();
  });

  it('removes the row and clears its selection after a confirmed delete', async () => {
    vi.mocked(deleteSession).mockResolvedValue(undefined);
    await renderLoadedTable();

    chooseAction('Delete');
    expect(deleteSession).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(screen.queryByRole('row', { name: /Communication/ })).not.toBeInTheDocument());
    expect(deleteSession).toHaveBeenCalledExactlyOnceWith(session.id);
    expect(tableProps.selection.removeSelectedSession).toHaveBeenCalledExactlyOnceWith(session.id);
  });

  it('keeps the row and selection when a delete fails', async () => {
    vi.mocked(deleteSession).mockRejectedValue(new Error('offline'));
    await renderLoadedTable();

    chooseAction('Delete');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Communication/ })).toBeInTheDocument();
    expect(tableProps.selection.removeSelectedSession).not.toHaveBeenCalled();
  });
});

/** Shows the loaded session to a writer, with its roster in the cache to watch for reloads. */
async function renderLoadedTable() {
  const { queryClient } = renderWithQueryClient(<SessionTable {...tableProps} />);
  queryClient.setQueryData(['sessions', session.id, 'roster'], []);
  await screen.findByRole('row', { name: /Communication/ });

  return { rosterReloads: () => queryClient.getQueryState(['sessions', session.id, 'roster'])?.isInvalidated };
}

/** Opens the session's row menu and clicks one of its actions. @example chooseAction('Edit') */
function chooseAction(label: string) {
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Communication' }));
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
}
