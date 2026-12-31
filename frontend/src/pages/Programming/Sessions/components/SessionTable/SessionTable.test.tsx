import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../tests/factories/session';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { getSessionTableData } from './api/sessionTable.api';
import SessionTable from './SessionTable';

vi.mock('./api/sessionTable.api', () => ({ getSessionTableData: vi.fn() }));

const session = makeProgramSession();
const filters: SessionFilters = {
  search: 'Comm', programIds: ['program-1'], cycleIds: ['cycle-1'], sessionTypes: ['Regular'], statuses: ['upcoming'],
};
const tableProps = {
  queryKey: ['sessions', 'table'],
  filters,
  preferences: makeTablePreferences('date', true),
  canWrite: false,
  actions: { edit: vi.fn(), delete: vi.fn() },
  selection: { selectedSessionId: session.id, selectSession: vi.fn() },
};

describe('SessionTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionTableData).mockResolvedValue({ rows: [session], nextCursor: null });
  });

  it('waits for restored preferences, then requests sessions with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<SessionTable {...tableProps} ready={false} />);
    expect(getSessionTableData).not.toHaveBeenCalled();

    rerender(<SessionTable {...tableProps} />);

    expect(await screen.findByText('Communication')).toBeInTheDocument();
    expect(getSessionTableData).toHaveBeenCalledExactlyOnceWith(
      filters,
      { signal: expect.any(AbortSignal) },
      { key: 'date', direction: 'desc', cursor: null },
    );
  });

  it('marks the selected session and selects the clicked row', async () => {
    renderWithQueryClient(<SessionTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Communication/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectSession).toHaveBeenCalledExactlyOnceWith(session);
  });
});
