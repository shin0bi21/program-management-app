import type { ComponentProps } from 'react';
import { render, renderHook } from '@testing-library/react';
import type { CellContext, ColumnDef } from '@tanstack/react-table';
import { expect, it, vi } from 'vitest';

import type { ActionItem } from '../../../../../../common/components/ActionsMenu/ActionsMenu';
import type { Program, ProgramTableRow } from '../../../types';
import useProgramTable from './useProgramTable';

const menu = vi.hoisted<{ items: ActionItem[] }>(() => ({ items: [] }));
vi.mock('../../../../../../common/components/ActionsMenu/ActionsMenu', () => ({
  default: ({ items }: ComponentProps<typeof import('../../../../../../common/components/ActionsMenu/ActionsMenu').default>) => {
    menu.items = items;
    return <div />;
  },
}));

it('routes program management actions to the selected row', () => {
  const program = {
    id: 'program-1', title: 'Soft Skills', description: null, enrollmentRequired: true, minAge: 12, maxAge: 15, defaultDayOfWeek: 'tuesday' as const, defaultStartTime: '17:00', defaultEndTime: '19:30', timezone: 'America/Toronto', type: 'youth',
  } as Program;
  const onEdit = vi.fn();
  const onManageCycles = vi.fn();
  const { result } = renderHook(() => useProgramTable({
    onEdit,
    onManageCycles,
    canWrite: true,
    status: { assignments: [], loading: false, error: null },
  }));

  const actionColumn = result.current.find(column => column.id === 'actions') as ColumnDef<ProgramTableRow>;
  const content = (actionColumn.cell as (context: CellContext<ProgramTableRow, unknown>) => unknown)(
    { row: { original: program } } as CellContext<ProgramTableRow, unknown>,
  );
  render(<>{content}</>);
  menu.items.find(item => item.id === 'edit')!.onClick();
  expect(onEdit).toHaveBeenCalledWith(program);
  menu.items.find(item => item.id === 'cycles')!.onClick();
  expect(onManageCycles).toHaveBeenCalledWith(program);
});

it('omits program management actions for read-only viewers', () => {
  const { result } = renderHook(() => useProgramTable({
    onEdit: vi.fn(),
    onManageCycles: vi.fn(),
    canWrite: false,
    status: { assignments: [], loading: false, error: null },
  }));

  expect(result.current.some(column => column.id === 'actions')).toBe(false);
});

it('shows program type before ages and enrollment for youth and internal programs', () => {
  const { result } = renderHook(() => useProgramTable({
    onEdit: vi.fn(),
    onManageCycles: vi.fn(),
    canWrite: true,
    status: { assignments: [], loading: false, error: null },
  }));
  expect(result.current.slice(0, 4).map(column => column.header))
    .toEqual(['Program', 'Type', 'Ages', 'Enrollment Required']);

  const internal: ProgramTableRow = { id: 'operations', title: 'Operations', type: 'internal' };
  const youth: Program = {
    id: 'youth', title: 'Soft Skills', type: 'youth', enrollmentRequired: true,
    minAge: 12, maxAge: 15, defaultDayOfWeek: null, defaultStartTime: null, defaultEndTime: null, timezone: 'America/Toronto',
  };
  const columns = result.current.filter(column => ['type', 'ages', 'enrollmentRequired', 'status'].includes(column.id ?? ''));
  const values = (row: ProgramTableRow) => columns.map(column => 'accessorFn' in column && column.accessorFn?.(row, 0));

  expect(values(internal)).toEqual(['Internal', '—', '—', '—']);
  expect(values(youth)).toEqual(['Youth', '12–15', 'Yes', 'Inactive']);
  const actionColumn = result.current.find(column => column.id === 'actions') as ColumnDef<ProgramTableRow>;
  const actionCell = actionColumn.cell as (context: CellContext<ProgramTableRow, unknown>) => unknown;
  expect(actionCell({ row: { original: internal } } as CellContext<ProgramTableRow, unknown>)).toBeNull();
});

it.each([
  { states: ['active', 'completed'] as const, loading: false, error: null, expected: 'Active' },
  { states: ['upcoming', 'completed'] as const, loading: false, error: null, expected: 'Inactive' },
  { states: [] as const, loading: false, error: null, expected: 'Inactive' },
  { states: [] as const, loading: true, error: null, expected: 'Loading…' },
  { states: ['active'] as const, loading: false, error: 'Failed', expected: 'Unavailable' },
])('shows $expected from assigned cycle state without treating unknown data as inactive', ({ states, loading, error, expected }) => {
  const assignments = [
    ...states.map(state => ({ programId: 'program-1', state })),
    { programId: 'another-program', state: 'active' as const },
  ];
  const { result } = renderHook(() => useProgramTable({
    onEdit: vi.fn(),
    onManageCycles: vi.fn(),
    canWrite: false,
    status: { assignments, loading, error },
  }));
  const statusColumn = result.current.find(column => column.id === 'status');

  expect(statusColumn && 'accessorFn' in statusColumn && statusColumn.accessorFn?.({ id: 'program-1', type: 'youth' } as Program, 0))
    .toBe(expected);
});
