import type { ComponentProps } from 'react';
import { act, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeProgram } from '../../../tests/factories/program';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import { getProgramCycleAssignments } from './api/programCycleAssignments.api';
import Programs from './Programs';
import type ProgramTable from './components/ProgramTable/ProgramTable';
import type ProgramOverviewDashboard from './components/ProgramOverviewDashboard/ProgramOverviewDashboard';

const children = vi.hoisted(() => ({
  table: null as ComponentProps<typeof ProgramTable> | null,
  overview: null as ComponentProps<typeof ProgramOverviewDashboard> | null,
}));

// Capture page contracts without loading child queries or rendering their forms.
vi.mock('./components/ProgramTable/ProgramTable', () => ({
  default: (props: ComponentProps<typeof ProgramTable>) => {
    children.table = props;
    return <div data-testid="program-table" />;
  },
}));
vi.mock('./components/ProgramOverviewDashboard/ProgramOverviewDashboard', () => ({
  default: (props: ComponentProps<typeof ProgramOverviewDashboard>) => {
    children.overview = props;
    return null;
  },
}));
vi.mock('./api/programCycleAssignments.api', () => ({ getProgramCycleAssignments: vi.fn() }));
const auth = vi.hoisted(() => ({ role: 'admin' }));
vi.mock('../../../auth/session', () => ({ useAuth: () => auth }));

const program = makeProgram();

describe('Programs', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    Object.assign(children, {
      table: null, overview: null,
    });
    auth.role = 'admin';
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([]);
  });

  // Entry and readiness.
  it.each([
    ['admin', true],
    ['staff', false],
  ])('sets program editing for %s to %s', async (role, canWrite) => {
    auth.role = role;
    renderPage();
    await screen.findByTestId('program-table');

    expect(children.table?.canWrite).toBe(canWrite);
  });

  // Selection and coordination.
  it('passes the selected program to its overview', async () => {
    renderPage();
    await screen.findByTestId('program-table');

    act(() => children.table!.selection.selectProgram(program));

    expect(children.overview?.program).toBe(program);
    expect(children.table?.selection.selectedProgramId).toBe(program.id);
  });

  it('shows the saved program in its overview', async () => {
    const saved = { ...program, title: 'Updated Skills' };
    renderPage();
    await screen.findByTestId('program-table');
    act(() => children.table!.selection.selectProgram(program));

    act(() => children.table!.selection.updateSelectedProgram(saved));

    expect(children.overview?.program).toBe(saved);
  });
});

/** Opens Programs with its real page data and an isolated query cache. @example renderPage() */
function renderPage() {
  return renderWithQueryClient(<Programs />);
}
