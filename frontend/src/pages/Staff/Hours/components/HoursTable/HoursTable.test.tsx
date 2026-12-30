import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeHoursItem } from '../../../../../tests/factories/hours';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { HoursFilters } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { getHoursTableData } from './api/hoursTable.api';
import HoursTable from './HoursTable';

vi.mock('./api/hoursTable.api', () => ({ getHoursTableData: vi.fn() }));

const entry = makeHoursItem();
const filters: HoursFilters = {
  search: 'Team', staffIds: ['staff-1'], programIds: ['program-1'], cycleIds: ['cycle-1'], categories: ['meeting'],
};
const tableProps = {
  queryKey: ['hours', 'table'],
  filters,
  preferences: makeTablePreferences('date', true),
  canWrite: false,
  actions: { edit: vi.fn(), delete: vi.fn() },
  selection: { selectedRowId: entry.id, selectRow: vi.fn() },
};

describe('HoursTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getHoursTableData).mockResolvedValue({ rows: [entry], nextCursor: null });
  });

  it('waits for restored preferences, then requests hours with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<HoursTable {...tableProps} ready={false} />);
    expect(getHoursTableData).not.toHaveBeenCalled();

    rerender(<HoursTable {...tableProps} />);

    expect(await screen.findByText('Team meeting')).toBeInTheDocument();
    expect(getHoursTableData).toHaveBeenCalledExactlyOnceWith(
      filters,
      { signal: expect.any(AbortSignal) },
      { key: 'date', direction: 'desc', cursor: null },
    );
  });

  it('marks the selected entry and selects the clicked row', async () => {
    renderWithQueryClient(<HoursTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Team meeting/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectRow).toHaveBeenCalledExactlyOnceWith(entry);
  });
});
