import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeYouthProfile } from '../../../../tests/factories/youth';
import { renderWithQueryClient } from '../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../tests/tableTestUtils';
import type { YouthFilters } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import type { YouthModalProps } from '../YouthModal/YouthModal';
import { getYouthTableData } from './api/youthTable.api';
import YouthTable from './YouthTable';

const youthModal = vi.hoisted(() => ({ props: null as YouthModalProps | null }));

// The form and its save belong to YouthModal's own tests.
vi.mock('../YouthModal/YouthModal', () => ({
  default: (props: YouthModalProps) => {
    youthModal.props = props;
    return null;
  },
}));
vi.mock('./api/youthTable.api', () => ({ getYouthTableData: vi.fn() }));
vi.mock('../../api/youth.api', () => ({
  getYouthProfileNoteReferenceData: vi.fn().mockResolvedValue({ categories: [{ id: 'general', name: 'General' }] }),
}));

const profile = makeYouthProfile();
const filters: YouthFilters = {
  search: 'Jamie', programIds: ['program-1'], cycleIds: ['cycle-1'], schoolIds: ['school-1'],
};
const tableProps = {
  queryKey: ['youth'],
  filters,
  preferences: makeTablePreferences('firstName', true),
  canWrite: true,
  selection: { selectedProfileId: profile.id, selectProfile: vi.fn(), updateSelectedProfile: vi.fn() },
};

describe('YouthTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    youthModal.props = null;
    vi.mocked(getYouthTableData).mockResolvedValue({ rows: [profile], nextCursor: null });
  });

  it('waits for restored preferences, then requests youth with the applied filters and order', async () => {
    const { rerender } = renderWithQueryClient(<YouthTable {...tableProps} ready={false} />);
    expect(getYouthTableData).not.toHaveBeenCalled();

    rerender(<YouthTable {...tableProps} />);

    expect(await screen.findByRole('row', { name: /Jamie Test/ })).toBeInTheDocument();
    expect(getYouthTableData).toHaveBeenCalledExactlyOnceWith(
      { ...filters, sort: 'firstName', direction: 'desc' },
      { signal: expect.any(AbortSignal) },
    );
  });

  it('marks the selected youth and selects the clicked row', async () => {
    renderWithQueryClient(<YouthTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Jamie Test/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectProfile).toHaveBeenCalledExactlyOnceWith(profile);
  });

  it('offers no way to add or change profiles to read-only users', async () => {
    renderWithQueryClient(<YouthTable {...tableProps} canWrite={false} />);

    await screen.findByRole('row', { name: /Jamie Test/ });
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions for Jamie Test' })).not.toBeInTheDocument();
  });

  it('reloads the table after a profile is added without changing the selection', async () => {
    await renderLoadedTable();

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    act(() => youthModal.props!.onSaved(makeYouthProfile({ id: 'youth-2' })));

    await waitFor(() => expect(getYouthTableData).toHaveBeenCalledTimes(2));
    expect(tableProps.selection.updateSelectedProfile).not.toHaveBeenCalled();
  });

  it('updates the row, selected profile, and edit history after an edit without reloading the table', async () => {
    const saved = makeYouthProfile({ firstName: 'Updated' });
    const { auditReloads } = await renderLoadedTable();

    chooseAction('Edit Profile');
    expect(youthModal.props!.youthData).toEqual(profile);
    act(() => youthModal.props!.onSaved(saved));

    expect(await screen.findByRole('row', { name: /Updated Test/ })).toBeInTheDocument();
    expect(tableProps.selection.updateSelectedProfile).toHaveBeenCalledExactlyOnceWith(saved);
    expect(getYouthTableData).toHaveBeenCalledOnce();
    expect(auditReloads()).toBe(true);
  });

  it('opens the note editor from the row action without selecting the youth', async () => {
    await renderLoadedTable();

    chooseAction('Add Note');

    expect(screen.getByRole('dialog', { name: 'Add Profile Note' })).toBeInTheDocument();
    expect(tableProps.selection.selectProfile).not.toHaveBeenCalled();
  });
});

/** Shows the loaded profile to a writer, with its edits in the cache to watch for reloads. */
async function renderLoadedTable() {
  const { queryClient } = renderWithQueryClient(<YouthTable {...tableProps} />);
  queryClient.setQueryData(['audit', 'youth'], []);
  await screen.findByRole('row', { name: /Jamie Test/ });

  return { auditReloads: () => queryClient.getQueryState(['audit', 'youth'])?.isInvalidated };
}

/** Opens the profile's row menu and clicks one of its actions. @example chooseAction('Edit Profile') */
function chooseAction(label: string) {
  fireEvent.click(screen.getByRole('button', { name: 'More actions for Jamie Test' }));
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
}
