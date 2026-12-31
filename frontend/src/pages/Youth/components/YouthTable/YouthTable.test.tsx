import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeYouthProfile } from '../../../../tests/factories/youth';
import { renderWithQueryClient } from '../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../tests/tableTestUtils';
import type { YouthFilters } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import { getYouthTableData } from './api/youthTable.api';
import YouthTable from './YouthTable';

vi.mock('./api/youthTable.api', () => ({ getYouthTableData: vi.fn() }));

const profile = makeYouthProfile();
const filters: YouthFilters = {
  search: 'Jamie', programIds: ['program-1'], cycleIds: ['cycle-1'], schoolIds: ['school-1'],
};
const tableProps = {
  queryKey: ['youth', 'table'],
  filters,
  preferences: makeTablePreferences('firstName', true),
  canWrite: false,
  actions: { editYouth: vi.fn(), addNote: vi.fn() },
  selection: { selectedProfileId: profile.id, selectProfile: vi.fn() },
};

describe('YouthTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getYouthTableData).mockResolvedValue({ rows: [profile], nextCursor: null });
  });

  it('waits for restored preferences, then requests youth with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<YouthTable {...tableProps} ready={false} />);
    expect(getYouthTableData).not.toHaveBeenCalled();

    rerender(<YouthTable {...tableProps} />);

    expect(await screen.findByRole('row', { name: /Jamie Test/ })).toBeInTheDocument();
    expect(getYouthTableData).toHaveBeenCalledExactlyOnceWith(
      filters,
      { signal: expect.any(AbortSignal) },
      { key: 'firstName', direction: 'desc', cursor: null },
    );
  });

  it('marks the selected youth and selects the clicked row', async () => {
    renderWithQueryClient(<YouthTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Jamie Test/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectProfile).toHaveBeenCalledExactlyOnceWith(profile);
  });
});
