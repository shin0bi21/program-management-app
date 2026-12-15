import type { ComponentProps } from 'react';
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import useLeadTableData from './hooks/useLeadTableData';
import LeadTable from './LeadTable';

vi.mock('./hooks/useLeadTableData', () => ({ default: vi.fn() }));
const tableFiltered = vi.hoisted(() => ({ current: undefined as boolean | undefined }));
vi.mock('../../../../common/components/Table/Table', () => ({
  default: ({ filtered }: ComponentProps<typeof import('../../../../common/components/Table/Table').default>) => {
    tableFiltered.current = filtered;
    return null;
  },
}));

it('marks the table filtered from the applied lead filters', () => {
  vi.mocked(useLeadTableData).mockReturnValue({
    rows: [], loading: false, refreshing: false, error: '',
    hasNextPage: false, loadingNextPage: false, nextPageError: '', retryNextPage: vi.fn(), loadNextPage: vi.fn(), retry: vi.fn(), refreshNotice: undefined,
  });
  render(<LeadTable
    queryKey={['leads', 'table']}
    columns={[]}
    filters={{ search: '', origins: ['external'], statuses: ['new'], programIds: [], submitterRoles: [] }}
    preferences={{
      hiddenColumns: [],
      sorting: { key: 'created', direction: 'desc' },
      columnWidths: {},
      setSorting: vi.fn(),
      setColumnWidths: vi.fn(),
    }}
    selection={{ selectedLeadId: null, selectLead: vi.fn() }}
  />);
  expect(tableFiltered.current).toBe(true);
});
