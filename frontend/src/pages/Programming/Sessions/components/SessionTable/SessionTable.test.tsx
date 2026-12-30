import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { makeProgramSession } from '../../../../../tests/factories/session';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { SessionFilters } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { getSessionTableData } from './api/sessionTable.api';
import SessionTable from './SessionTable';

vi.mock('./api/sessionTable.api', () => ({ getSessionTableData: vi.fn() }));

const filters: SessionFilters = {
  search: 'Comm', programIds: ['program-1'], cycleIds: ['cycle-1'], sessionTypes: ['Regular'], statuses: ['upcoming'],
};
const tableProps = {
  queryKey: ['sessions', 'table'],
  filters,
  preferences: makeTablePreferences('date', true),
  canWrite: false,
  actions: { edit: vi.fn(), delete: vi.fn() },
  selection: { selectedSessionId: null, selectSession: vi.fn() },
};

it('waits for restored preferences, then requests sessions with the applied filters and order', async () => {
  vi.mocked(getSessionTableData).mockResolvedValue({ rows: [makeProgramSession()], nextCursor: null });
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
