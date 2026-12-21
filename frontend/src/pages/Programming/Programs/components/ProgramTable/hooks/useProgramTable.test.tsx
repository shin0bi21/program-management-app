import type { ComponentProps } from 'react';
import { render, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import type { ActionItem } from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import type { ProgramCycleAssignment } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import type { Program } from '../../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import type { ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import useProgramTable from './useProgramTable';

const menu = vi.hoisted<{ items: ActionItem[] }>(() => ({ items: [] }));
vi.mock('../../../../../../common/components/ActionsMenu/ActionsMenu', () => ({
  default: ({ items }: ComponentProps<typeof import('../../../../../../common/components/ActionsMenu/ActionsMenu').default>) => {
    menu.items = items;
    return <div />;
  },
}));

const assignment = (programId: string, status: ProgramCycleAssignment['status']): ProgramCycleAssignment => ({
  programId, cycleId: `${programId}-${status}`, program: 'Soft Skills', cycle: 'Fall',
  enrollmentRequired: true, minAge: null, maxAge: null, startsOn: '2026-09-01', endsOn: '2026-12-01',
  status, enrolledCount: 0, uniqueAttendeeCount: 0,
});

it('routes program management actions to the selected row', () => {
  const program = {
    id: 'program-1', title: 'Soft Skills', description: null, enrollmentRequired: true, minAge: 12, maxAge: 15, defaultDayOfWeek: 'tuesday' as const, defaultStartTime: '17:00', defaultEndTime: '19:30', type: 'youth',
  } as Program;
  const actions = { editProgram: vi.fn(), manageProgramCycles: vi.fn() };
  const { result } = renderHook(() => useProgramTable({
    actions,
    canWrite: true,
    status: { assignments: [], loading: false, error: '' },
  }));

  const actionColumn = result.current.find(column => column.id === 'actions')!;
  render(<>{renderTableCell(actionColumn, program)}</>);
  menu.items.find(item => item.id === 'edit')!.onClick();
  expect(actions.editProgram).toHaveBeenCalledWith(program);
  menu.items.find(item => item.id === 'cycles')!.onClick();
  expect(actions.manageProgramCycles).toHaveBeenCalledWith(program);
});

it('omits program management actions for read-only viewers', () => {
  const { result } = renderHook(() => useProgramTable({
    actions: { editProgram: vi.fn(), manageProgramCycles: vi.fn() },
    canWrite: false,
    status: { assignments: [], loading: false, error: '' },
  }));

  expect(result.current.some(column => column.id === 'actions')).toBe(false);
});

it('shows program type before ages and enrollment for youth and internal programs', () => {
  const { result } = renderHook(() => useProgramTable({
    actions: { editProgram: vi.fn(), manageProgramCycles: vi.fn() },
    canWrite: true,
    status: { assignments: [], loading: false, error: '' },
  }));
  expect(result.current.slice(0, 4).map(column => column.header))
    .toEqual(['Program', 'Type', 'Ages', 'Enrollment Required']);

  const internal: ProgramTableRow = {
    id: 'operations', title: 'Operations', description: null, type: 'internal', enrollmentRequired: null,
    minAge: null, maxAge: null, defaultDayOfWeek: null, defaultStartTime: null, defaultEndTime: null,
  };
  const youth: Program = {
    id: 'youth', title: 'Soft Skills', description: null, type: 'youth', enrollmentRequired: true,
    minAge: 12, maxAge: 15, defaultDayOfWeek: null, defaultStartTime: null, defaultEndTime: null, categoryIds: ['session', 'planning_prep'],
  };
  const columns = result.current.filter(column => ['type', 'ages', 'enrollmentRequired', 'status'].includes(column.id ?? ''));
  const values = (row: ProgramTableRow) => columns.map(column => 'accessorFn' in column && column.accessorFn?.(row, 0));

  expect(values(internal)).toEqual(['Internal', '—', '—', '—']);
  expect(values(youth)).toEqual(['Youth', '12–15', 'Yes', 'Inactive']);
  const actionColumn = result.current.find(column => column.id === 'actions')!;
  expect(renderTableCell(actionColumn, internal)).toBeNull();
});

it.each([
  { statuses: ['active', 'completed'] as const, loading: false, error: '', expected: 'Active' },
  { statuses: ['upcoming', 'completed'] as const, loading: false, error: '', expected: 'Inactive' },
  { statuses: [] as const, loading: false, error: '', expected: 'Inactive' },
  { statuses: [] as const, loading: true, error: '', expected: 'Loading…' },
  { statuses: ['active'] as const, loading: false, error: 'Failed', expected: 'Unavailable' },
])('shows $expected from assigned cycle status without treating unknown data as inactive', ({ statuses, loading, error, expected }) => {
  const assignments = [
    ...statuses.map(status => assignment('program-1', status)),
    assignment('another-program', 'active'),
  ];
  const { result } = renderHook(() => useProgramTable({
    actions: { editProgram: vi.fn(), manageProgramCycles: vi.fn() },
    canWrite: false,
    status: { assignments, loading, error },
  }));
  const statusColumn = result.current.find(column => column.id === 'status');

  expect(statusColumn && 'accessorFn' in statusColumn && statusColumn.accessorFn?.({ id: 'program-1', type: 'youth' } as Program, 0))
    .toBe(expected);
});
