import type { ComponentProps } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import { getCycleReferences, getProgramCategoryReferences } from '../../../common/features/referenceData/api/referenceData.api';
import { getProgramCycleAssignments } from './api/programCycleAssignments.api';
import { setProgram } from './api/programs.api';
import type { Program } from '../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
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
vi.mock('./api/programs.api', () => ({ setProgram: vi.fn(), setProgramCycles: vi.fn() }));
vi.mock('../../../common/features/referenceData/api/referenceData.api', () => ({
  getCycleReferences: vi.fn(),
  getProgramCategoryReferences: vi.fn(),
}));
const auth = vi.hoisted(() => ({ permissions: [] as string[] }));
vi.mock('../../../auth/authContext', () => ({ useAuth: () => auth }));

const program: Program = {
  id: 'program-1', title: 'Soft Skills', description: 'Life skills', enrollmentRequired: true,
  minAge: 12, maxAge: 15, defaultDayOfWeek: 'tuesday', defaultStartTime: '17:00',
  defaultEndTime: '19:30', categoryIds: ['session', 'planning_prep'], type: 'youth',
};
const cycle = {
  id: 'cycle-1', title: 'Fall 2026', startsOn: '2026-09-01', endsOn: '2027-01-31', status: 'upcoming' as const,
};
const assignmentChanges = { updatedProgramCycles: [], removedProgramCycles: [], updatedYouth: [] };

describe('Programs', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    Object.assign(children, {
      table: null, overview: null,
    });
    auth.permissions = ['read:programs', 'write:programs', 'write:enrollments', 'read:youth_profiles', 'read:attendance', 'read:sessions'];
    vi.mocked(getCycleReferences).mockResolvedValue([cycle]);
    vi.mocked(getProgramCategoryReferences).mockResolvedValue([
      { id: 'session', name: 'Session' },
      { id: 'planning_prep', name: 'Planning / Prep' },
    ]);
    vi.mocked(getProgramCycleAssignments).mockResolvedValue([]);
  });

  // Entry and readiness.
  it('allows roster management for assigned staff without program editing', async () => {
    auth.permissions = ['read:programs', 'write:enrollments', 'read:youth_profiles'];
    renderPage();
    await screen.findByTestId('program-table');

    expect(children.overview?.canManageRoster).toBe(true);
    expect(children.overview?.canViewYouthReport).toBe(false);
    expect(children.table?.canWrite).toBe(false);
    expect(screen.queryByRole('button', { name: '+ Add Program' })).not.toBeInTheDocument();
  });

  it.each([
    ['read:programs'],
    ['read:programs', 'write:enrollments'],
    ['read:programs', 'read:youth_profiles'],
  ])('requires enrollment write and youth read access for roster entry: %j', async (...permissions) => {
    auth.permissions = permissions;
    renderPage();
    await screen.findByTestId('program-table');

    expect(children.overview?.canManageRoster).toBe(false);
  });

  // Selection and coordination.
  it('passes the selected program to its overview', async () => {
    renderPage();
    await screen.findByTestId('program-table');

    act(() => children.table!.onProgramSelect!(program));

    expect(children.overview?.program).toBe(program);
  });

  // Commands and dialogs.
  it('opens assignment management for the selected existing program', async () => {
    renderPage();
    await screen.findByTestId('program-table');

    act(() => children.table!.actions.manageProgramCycles(program));
    expect(await screen.findByRole('dialog', { name: `Assigned Cycles — ${program.title}` })).toBeInTheDocument();
    expect(await screen.findByText(cycle.title)).toBeInTheDocument();
  });

  it('updates the selected program overview after editing', async () => {
    const saved = { ...program, title: 'Updated Skills' };
    vi.mocked(setProgram).mockResolvedValue({ program: saved, ...assignmentChanges });
    renderPage();
    await screen.findByTestId('program-table');
    act(() => children.table!.onProgramSelect!(program));
    act(() => children.table!.actions.editProgram(program));

    expect(screen.getByRole('textbox', { name: 'Program Title' })).toHaveValue(program.title);
    await screen.findByLabelText('Session');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(children.overview?.program).toBe(saved));
    expect(children.table?.selectedProgramId).toBe(saved.id);
  });

  it('refreshes the program list after creation', async () => {
    vi.mocked(setProgram).mockResolvedValue({ program: { ...program, id: 'program-2' }, ...assignmentChanges });
    const { queryClient } = renderPage();
    await screen.findByTestId('program-table');
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    expect(screen.queryByRole('button', { name: 'Manage Cycles' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '+ Add Program' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Program Title' }), { target: { value: 'New program' } });
    fireEvent.click(await screen.findByLabelText('Session'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['programs', 'table'] }));
  });
});

/** Opens Programs with its real page data, actions, and an isolated query cache. @example renderPage() */
function renderPage() {
  return renderWithQueryClient(<Programs />);
}
