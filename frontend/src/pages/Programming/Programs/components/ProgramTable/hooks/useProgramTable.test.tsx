import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { makeProgram } from '../../../../../../tests/factories/program';
import { makeProgramCycle } from '../../../../../../tests/factories/programCycle';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import type { ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';
import useProgramTable from './useProgramTable';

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
  const columns = result.current.filter(column => ['type', 'ages', 'enrollmentRequired', 'status'].includes(column.id ?? ''));
  const values = (row: ProgramTableRow) => columns.map(column => 'accessorFn' in column && column.accessorFn?.(row, 0));

  expect(values(internal)).toEqual(['Internal', '—', '—', '—']);
  expect(values(makeProgram())).toEqual(['Youth', '12–15', 'Yes', 'Inactive']);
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
    ...statuses.map(status => makeProgramCycle({ cycleId: `cycle-${status}`, status })),
    makeProgramCycle({ programId: 'another-program' }),
  ];
  const { result } = renderHook(() => useProgramTable({
    actions: { editProgram: vi.fn(), manageProgramCycles: vi.fn() },
    canWrite: false,
    status: { assignments, loading, error },
  }));
  const statusColumn = result.current.find(column => column.id === 'status');

  expect(statusColumn && 'accessorFn' in statusColumn && statusColumn.accessorFn?.(makeProgram(), 0))
    .toBe(expected);
});

it('omits program management actions for read-only viewers', () => {
  const { result } = renderHook(() => useProgramTable({
    actions: { editProgram: vi.fn(), manageProgramCycles: vi.fn() },
    canWrite: false,
    status: { assignments: [], loading: false, error: '' },
  }));

  expect(result.current.some(column => column.id === 'actions')).toBe(false);
});

it('routes program management actions to the selected row', () => {
  const program = makeProgram();
  const actions = { editProgram: vi.fn(), manageProgramCycles: vi.fn() };
  const { result } = renderHook(() => useProgramTable({
    actions,
    canWrite: true,
    status: { assignments: [], loading: false, error: '' },
  }));

  const actionColumn = result.current.find(column => column.id === 'actions')!;
  render(<>{renderTableCell(actionColumn, program)}</>);

  const trigger = screen.getByRole('button', { name: 'Actions for Soft Skills' });
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('menuitem', { name: 'Edit Program' }));
  expect(actions.editProgram).toHaveBeenCalledWith(program);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('menuitem', { name: 'Assigned Cycles' }));
  expect(actions.manageProgramCycles).toHaveBeenCalledWith(program);
});
