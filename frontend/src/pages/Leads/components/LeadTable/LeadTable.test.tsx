import type { ComponentProps } from 'react';
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useLeadTableData } from './hooks/useLeadTableData';
import LeadTable from './LeadTable';

vi.mock('./hooks/useLeadTableData', () => ({ useLeadTableData: vi.fn() }));
const tableMessage = vi.hoisted(() => ({ current: undefined as string | undefined }));
vi.mock('../../../../common/components/Table/Table', () => ({
  default: ({ emptyMessage }: ComponentProps<typeof import('../../../../common/components/Table/Table').default>) => {
    tableMessage.current = emptyMessage;
    return null;
  },
}));

it('selects the empty message from the applied lead filters', () => {
  vi.mocked(useLeadTableData).mockReturnValue({
    leads: [], loading: false, refreshing: false, error: '',
    hasNextPage: false, loadingNextPage: false, nextPageError: '', retryNextPage: vi.fn(), loadNextPage: vi.fn(), retry: vi.fn(), refreshNotice: undefined,
  });
  render(<LeadTable
    queryKey={['leads', 'table']}
    columns={[]}
    filters={{ statuses: ['new'] }}
    preferences={{
      hiddenColumns: [],
      sorting: { key: 'created', direction: 'desc' },
      columnWidths: {},
      setSorting: vi.fn(),
      setColumnWidths: vi.fn(),
    }}
    selectedLeadId={null}
    onLeadSelect={vi.fn()}
  />);
  expect(tableMessage.current).toBe('No leads match these filters');
});
