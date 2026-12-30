import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeLead } from '../../../../tests/factories/lead';
import { renderWithQueryClient } from '../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../tests/tableTestUtils';
import type { LeadFilters } from '../../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import { getLeadTableData } from './api/leadTable.api';
import LeadTable from './LeadTable';

vi.mock('./api/leadTable.api', () => ({ getLeadTableData: vi.fn() }));

const lead = makeLead();
const filters: LeadFilters = {
  search: 'Avery', statuses: ['new'], programIds: ['program-1'], origins: ['external'], submitterRoles: ['parent'],
};
const tableProps = {
  queryKey: ['leads', 'table', 'external'],
  origin: 'external' as const,
  filters,
  preferences: makeTablePreferences('created', true),
  canWrite: false,
  actions: { edit: vi.fn(), delete: vi.fn(), signUp: vi.fn(), setStatus: vi.fn() },
  selection: { selectedLeadId: lead.id, selectLead: vi.fn() },
};

describe('LeadTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getLeadTableData).mockResolvedValue({ rows: [lead], nextCursor: null });
  });

  it('waits for restored preferences, then requests leads with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<LeadTable {...tableProps} ready={false} />);
    expect(getLeadTableData).not.toHaveBeenCalled();

    rerender(<LeadTable {...tableProps} />);

    expect(await screen.findByRole('row', { name: /Avery Outreach/ })).toBeInTheDocument();
    expect(getLeadTableData).toHaveBeenCalledExactlyOnceWith(
      filters,
      { signal: expect.any(AbortSignal) },
      { key: 'created', direction: 'desc', cursor: null },
    );
  });

  it('marks the selected lead and selects the clicked row', async () => {
    renderWithQueryClient(<LeadTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Avery Outreach/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectLead).toHaveBeenCalledExactlyOnceWith(lead);
  });
});
