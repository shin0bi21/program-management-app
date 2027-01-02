import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgram } from '../../../../../tests/factories/program';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeRecordSelection } from '../../../../../tests/selectionTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { ProgramTableRow } from '../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import type { ProgramCyclesModalProps } from '../ProgramCyclesModal/ProgramCyclesModal';
import type { ProgramModalProps } from '../ProgramModal/ProgramModal';
import { getProgramTableData } from './api/programTable.api';
import ProgramTable from './ProgramTable';

const modals = vi.hoisted(() => ({
  program: null as ProgramModalProps | null,
  cycles: null as ProgramCyclesModalProps | null,
}));

// The forms and their saves belong to each modal's own tests.
vi.mock('../ProgramModal/ProgramModal', () => ({
  default: (props: ProgramModalProps) => {
    modals.program = props;
    return null;
  },
}));
vi.mock('../ProgramCyclesModal/ProgramCyclesModal', () => ({
  default: (props: ProgramCyclesModalProps) => {
    modals.cycles = props;
    return null;
  },
}));
vi.mock('./api/programTable.api', () => ({ getProgramTableData: vi.fn() }));

const program = makeProgram();
const operations: ProgramTableRow = {
  id: 'operations', title: 'Operations', description: null, type: 'internal', enrollmentRequired: null,
  minAge: null, maxAge: null, defaultDayOfWeek: null, defaultStartTime: null, defaultEndTime: null,
};
const tableProps = {
  queryKey: ['programs'],
  assignments: { assignments: [], loading: false, ready: true, error: '', refresh: vi.fn() },
  preferences: makeTablePreferences('title', true),
  canWrite: true,
  selection: makeRecordSelection(program),
};

describe('ProgramTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(modals, { program: null, cycles: null });
    vi.mocked(getProgramTableData).mockResolvedValue({ rows: [program, operations], nextCursor: null });
  });

  it('requests programs in the selected order and shows them', async () => {
    renderWithQueryClient(<ProgramTable {...tableProps} />);

    expect(await screen.findByText('Operations')).toBeInTheDocument();
    expect(getProgramTableData).toHaveBeenCalledExactlyOnceWith(
      { sort: 'title', direction: 'desc' },
      { signal: expect.any(AbortSignal) },
    );
  });

  it('marks the selected program and selects the clicked row', async () => {
    renderWithQueryClient(<ProgramTable {...tableProps} />);
    const row = await screen.findByRole('row', { name: /Soft Skills/, selected: true });

    fireEvent.click(row);

    expect(tableProps.selection.selectRecord).toHaveBeenCalledExactlyOnceWith(program);
  });

  it('offers no way to add or change programs to staff', async () => {
    renderWithQueryClient(<ProgramTable {...tableProps} canWrite={false} />);

    await screen.findByRole('row', { name: /Soft Skills/ });
    expect(screen.queryByRole('button', { name: '+ Add Program' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions for Soft Skills' })).not.toBeInTheDocument();
  });

  it('reloads the table after a program is added', async () => {
    const { overviewReloads } = await renderLoadedTable();

    fireEvent.click(screen.getByRole('button', { name: '+ Add Program' }));
    act(() => modals.program!.onSaved(makeProgram({ id: 'program-2' })));

    await waitFor(() => expect(getProgramTableData).toHaveBeenCalledTimes(2));
    expect(overviewReloads()).toBe(false);
    expect(tableProps.selection.updateSelectedRecord).not.toHaveBeenCalled();
  });

  it('updates the row, selected program and overview after an edit without reloading the table', async () => {
    const saved = makeProgram({ title: 'Updated Skills' });
    const { overviewReloads } = await renderLoadedTable();

    chooseAction('Edit Program');
    expect(modals.program!.program).toEqual(program);
    act(() => modals.program!.onSaved(saved));

    expect(await screen.findByRole('row', { name: /Updated Skills/ })).toBeInTheDocument();
    expect(tableProps.selection.updateSelectedRecord).toHaveBeenCalledExactlyOnceWith(saved);
    expect(overviewReloads()).toBe(true);
    expect(getProgramTableData).toHaveBeenCalledOnce();
  });

  it('reloads the overview after assigned cycles are saved', async () => {
    const { overviewReloads } = await renderLoadedTable();

    chooseAction('Assigned Cycles');
    expect(modals.cycles!.program).toEqual(program);
    await act(() => modals.cycles!.onSaved());

    expect(overviewReloads()).toBe(true);
  });
});

/** Shows the loaded programs to an administrator, with an overview in the cache to watch for reloads. */
async function renderLoadedTable() {
  const { queryClient } = renderWithQueryClient(<ProgramTable {...tableProps} />);
  queryClient.setQueryData(['programs', 'overview'], []);
  await screen.findByRole('row', { name: /Soft Skills/ });

  return { overviewReloads: () => queryClient.getQueryState(['programs', 'overview'])?.isInvalidated };
}

/** Opens the program's row menu and clicks one of its actions. @example chooseAction('Edit Program') */
function chooseAction(label: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Actions for Soft Skills' }));
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
}
