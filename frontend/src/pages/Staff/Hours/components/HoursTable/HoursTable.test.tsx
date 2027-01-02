import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeHoursItem } from '../../../../../tests/factories/hours';
import { makeStaffReference } from '../../../../../tests/factories/staff';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeRecordSelection } from '../../../../../tests/selectionTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { HoursFilters } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import { deleteHours } from '../../api/hours.api';
import type { HoursModalProps } from '../HoursModal/HoursModal';
import { getHoursTableData } from './api/hoursTable.api';
import HoursTable from './HoursTable';

const hoursModal = vi.hoisted(() => ({ props: null as HoursModalProps | null }));

// The form and its save belong to HoursModal's own tests.
vi.mock('../HoursModal/HoursModal', () => ({
  default: (props: HoursModalProps) => {
    hoursModal.props = props;
    return null;
  },
}));
vi.mock('./api/hoursTable.api', () => ({ getHoursTableData: vi.fn() }));
vi.mock('../../api/hours.api', () => ({ deleteHours: vi.fn() }));

const entry = makeHoursItem();
const filters: HoursFilters = {
  search: 'Team', staffIds: ['staff-1'], programIds: ['program-1'], cycleIds: ['cycle-1'], categories: ['meeting'],
};
const tableProps = {
  queryKey: ['hours'],
  filters,
  preferences: makeTablePreferences('date', true),
  selection: { ...makeRecordSelection(entry), selectedStaff: makeStaffReference(), selectStaff: vi.fn() },
};

describe('HoursTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hoursModal.props = null;
    vi.mocked(getHoursTableData).mockResolvedValue({ rows: [entry], nextCursor: null });
  });

  it('waits for restored preferences, then requests hours with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<HoursTable {...tableProps} ready={false} />);
    expect(getHoursTableData).not.toHaveBeenCalled();

    rerender(<HoursTable {...tableProps} />);

    expect(await screen.findByText('Team meeting')).toBeInTheDocument();
    expect(getHoursTableData).toHaveBeenCalledExactlyOnceWith(
      { ...filters, sort: 'date', direction: 'desc' },
      { signal: expect.any(AbortSignal) },
    );
  });

  it('marks the selected entry and selects the clicked row', async () => {
    renderWithQueryClient(<HoursTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Team meeting/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectRecord).toHaveBeenCalledExactlyOnceWith(entry);
  });

  it('reloads the table and dashboards after hours are added', async () => {
    const { dashboardReloads } = await renderLoadedTable();

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    act(() => hoursModal.props!.onSaved(makeHoursItem({ id: 'hours-2' })));

    await waitFor(() => expect(getHoursTableData).toHaveBeenCalledTimes(2));
    expect(dashboardReloads()).toEqual([true, true]);
  });

  it('updates the row, selected entry, and dashboards after an edit without reloading the table', async () => {
    const saved = { ...entry, note: 'Updated meeting' };
    const { dashboardReloads } = await renderLoadedTable();

    chooseAction('Edit');
    expect(hoursModal.props!.entry).toEqual(entry);
    act(() => hoursModal.props!.onSaved(saved));

    expect(await screen.findByRole('row', { name: /Updated meeting/ })).toBeInTheDocument();
    expect(tableProps.selection.updateSelectedRecord).toHaveBeenCalledExactlyOnceWith(saved);
    expect(dashboardReloads()).toEqual([true, true]);
    expect(getHoursTableData).toHaveBeenCalledOnce();
  });

  it('keeps the row in place and warns about the order when an edit changes the date', async () => {
    const earlier = makeHoursItem({ id: 'hours-2', note: 'Planning', date: '2026-08-18' });
    vi.mocked(getHoursTableData).mockResolvedValue({ rows: [entry, earlier], nextCursor: null });
    await renderLoadedTable();

    chooseAction('Edit');
    act(() => hoursModal.props!.onSaved({ ...entry, date: '2026-08-17' }));

    expect(await screen.findByText('This table’s data is out of order.')).toBeInTheDocument();
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Team meeting');
    expect(getHoursTableData).toHaveBeenCalledOnce();
  });

  it('removes the row and clears the selected entry after a confirmed delete', async () => {
    vi.mocked(deleteHours).mockResolvedValue(undefined);
    const { dashboardReloads } = await renderLoadedTable();

    chooseAction('Delete');
    expect(deleteHours).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(screen.queryByRole('row', { name: /Team meeting/ })).not.toBeInTheDocument());
    expect(deleteHours).toHaveBeenCalledExactlyOnceWith(entry.id);
    expect(tableProps.selection.removeSelectedRecord).toHaveBeenCalledExactlyOnceWith(entry.id);
    expect(dashboardReloads()).toEqual([true, true]);
  });

  it('keeps the row when a delete fails', async () => {
    vi.mocked(deleteHours).mockRejectedValue(new Error('offline'));
    const { dashboardReloads } = await renderLoadedTable();

    chooseAction('Delete');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Team meeting/ })).toBeInTheDocument();
    expect(tableProps.selection.removeSelectedRecord).not.toHaveBeenCalled();
    expect(dashboardReloads()).toEqual([false, false]);
  });
});

/** Shows the loaded entry, with a summary and edit history in the cache to watch for reloads. */
async function renderLoadedTable() {
  const { queryClient } = renderWithQueryClient(<HoursTable {...tableProps} />);
  const dashboards = [['hours', 'dashboard'], ['audit', 'hours']];
  for (const queryKey of dashboards) queryClient.setQueryData(queryKey, []);
  await screen.findByRole('row', { name: /Team meeting/ });

  return { dashboardReloads: () => dashboards.map(queryKey => queryClient.getQueryState(queryKey)?.isInvalidated) };
}

/** Opens the entry's row menu and clicks one of its actions. @example chooseAction('Edit') */
function chooseAction(label: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Actions for Meeting on 2026-08-19' }));
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
}
