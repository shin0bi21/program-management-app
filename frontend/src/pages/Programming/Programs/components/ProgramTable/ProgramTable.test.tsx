import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { makeTablePreferences } from '../../../../../tests/tableTestUtils';
import type { ProgramTableRow } from '../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import { getProgramTableData } from './api/programTable.api';
import ProgramTable from './ProgramTable';

vi.mock('./api/programTable.api', () => ({ getProgramTableData: vi.fn() }));

const program: ProgramTableRow = {
  id: 'operations', title: 'Operations', description: null, type: 'internal', enrollmentRequired: null,
  minAge: null, maxAge: null, defaultDayOfWeek: null, defaultStartTime: null, defaultEndTime: null,
};

it('requests programs in the selected order and shows them', async () => {
  vi.mocked(getProgramTableData).mockResolvedValue({ rows: [program], nextCursor: null });
  renderWithQueryClient(<ProgramTable
    queryKey={['programs', 'table']}
    assignments={{ assignments: [], loading: false, ready: true, error: '', refresh: vi.fn() }}
    preferences={makeTablePreferences('title', true)}
    canWrite={false}
    actions={{ editProgram: vi.fn(), manageProgramCycles: vi.fn() }}
    selectedProgramId={undefined}
    onProgramSelect={vi.fn()}
  />);

  expect(await screen.findByText('Operations')).toBeInTheDocument();
  expect(getProgramTableData).toHaveBeenCalledExactlyOnceWith(
    { signal: expect.any(AbortSignal) },
    { key: 'title', direction: 'desc', cursor: null },
  );
});
