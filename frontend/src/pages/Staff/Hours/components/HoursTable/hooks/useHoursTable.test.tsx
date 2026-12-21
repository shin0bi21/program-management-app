import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { makeHoursItem } from '../../../../../../tests/factories/hours';
import { makeStaffReference } from '../../../../../../tests/factories/staff';
import { renderTableCell } from '../../../../../../tests/tableTestUtils';
import useHoursTable from './useHoursTable';

const useProgramCategoryReferences = vi.hoisted(() => vi.fn());
vi.mock('../../../../../../common/features/referenceData/hooks/useReferenceData', () => ({
  useProgramCategoryReferences,
}));

const writable = makeStaffReference();
const row = makeHoursItem({ id: 'entry-1' });
const defaultActions = {
  edit: vi.fn(),
  delete: vi.fn(),
  patch: vi.fn(),
};

describe('useHoursTable', () => {
  it('omits row actions for read-only users', () => {
    const { result } = renderHook(() => useHoursTable({
      canWrite: false,
      staff: [],
      actions: defaultActions,
    }));

    expect(result.current.some(column => column.id === 'actions')).toBe(false);
  });

  it('builds row actions only for writable staff', () => {
    const onEdit = vi.fn<Parameters<typeof useHoursTable>[0]['actions']['edit']>();
    const onDelete = vi.fn<Parameters<typeof useHoursTable>[0]['actions']['delete']>();
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      staff: [writable],
      actions: { edit: onEdit, delete: onDelete, patch: vi.fn() },
    }));
    const actionsColumn = result.current.find(column => column.id === 'actions')!;
    render(<>{renderTableCell(actionsColumn, row)}</>);

    const trigger = screen.getByRole('button', { name: 'Actions for Meeting on 2026-08-19' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(onEdit).toHaveBeenCalledWith(row);
    expect(onDelete).toHaveBeenCalledWith(row);
  });

  it('hides row actions for a read-only staff member in a writable table', () => {
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      staff: [{ ...writable, writable: false }],
      actions: defaultActions,
    }));

    const actionsColumn = result.current.find(column => column.id === 'actions')!;
    render(<>{renderTableCell(actionsColumn, row)}</>);

    expect(screen.queryByRole('button', { name: 'Actions for Meeting on 2026-08-19' })).not.toBeInTheDocument();
  });

  it('enables inline note preview and editing only for writable staff and patches note updates', async () => {
    const noteRow = makeHoursItem({ id: 'entry-1', note: 'Line one\nLine two' });
    const onPatch = vi.fn<Parameters<typeof useHoursTable>[0]['actions']['patch']>().mockResolvedValue(noteRow);
    const close = vi.fn();
    const save = vi.fn(async (persist: () => Promise<void>) => { await persist(); return true; });
    const setError = vi.fn();
    const { result: writableResult } = renderHook(() => useHoursTable({
      canWrite: true,
      staff: [writable],
      actions: { ...defaultActions, patch: onPatch },
    }));
    const writableNote = writableResult.current.find(column => column.id === 'note')!;
    expect(writableNote.cellInteraction?.canEdit?.(noteRow)).toBe(true);

    const { container } = render(<>
      {renderTableCell(writableNote, noteRow)}
      {writableNote.cellInteraction?.renderPreview?.({ row: noteRow, close })}
      {writableNote.cellInteraction?.renderEditor?.({
        row: noteRow,
        disabled: false,
        save,
        cancel: close,
        setError,
      })}
    </>);

    expect(container.querySelector('.table-input-preview')?.textContent).toBe('Line one Line two');
    expect(container.querySelector('.table-input-overlay')?.textContent).toBe('Line one\nLine two');

    const editor = screen.getByRole('textbox', { name: 'Edit note' });
    fireEvent.change(editor, { target: { value: 'Updated note' } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect(onPatch).toHaveBeenCalledExactlyOnceWith(noteRow, { note: 'Updated note' });

    const { result: readOnlyResult } = renderHook(() => useHoursTable({
      canWrite: true,
      staff: [{ ...writable, writable: false }],
      actions: defaultActions,
    }));
    const readOnlyNote = readOnlyResult.current.find(column => column.id === 'note')!;
    expect(readOnlyNote.cellInteraction?.canEdit?.(noteRow)).toBe(false);
  });

  it('enables inline hours editing for writable staff, validates numbers, and patches numeric updates', async () => {
    const hoursRow = makeHoursItem({ id: 'entry-1', hours: 2 });
    const onPatch = vi.fn<Parameters<typeof useHoursTable>[0]['actions']['patch']>().mockResolvedValue(hoursRow);
    const close = vi.fn();
    const save = vi.fn(async (persist: () => Promise<void>) => { await persist(); return true; });
    const setError = vi.fn();
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      staff: [writable],
      actions: { ...defaultActions, patch: onPatch },
    }));
    const hoursColumn = result.current.find(column => column.id === 'hours')!;
    expect(hoursColumn.cellInteraction?.canEdit?.(hoursRow)).toBe(true);

    render(<>{hoursColumn.cellInteraction?.renderEditor?.({
      row: hoursRow,
      disabled: false,
      save,
      cancel: close,
      setError,
    })}</>);
    const editor = screen.getByRole('spinbutton', { name: 'Edit hours' });

    fireEvent.change(editor, { target: { value: '' } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect(setError).toHaveBeenLastCalledWith('Enter a valid number.');
    expect(onPatch).not.toHaveBeenCalled();

    fireEvent.change(editor, { target: { value: '3.25' } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect(onPatch).toHaveBeenCalledExactlyOnceWith(hoursRow, { hours: 3.25 });
  });

  it('enables inline date editing for writable staff, validates date, and patches ISO dates', () => {
    const dateRow = makeHoursItem({ id: 'entry-1', date: '2026-08-19' });
    const onPatch = vi.fn<Parameters<typeof useHoursTable>[0]['actions']['patch']>().mockResolvedValue(dateRow);
    const close = vi.fn();
    const save = vi.fn(async (persist: () => Promise<void>) => { await persist(); return true; });
    const setError = vi.fn();
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      staff: [writable],
      actions: { ...defaultActions, patch: onPatch },
    }));
    const dateColumn = result.current.find(column => column.id === 'date')!;
    expect(dateColumn.cellInteraction?.canEdit?.(dateRow)).toBe(true);

    render(<>{dateColumn.cellInteraction?.renderEditor?.({
      row: dateRow,
      disabled: false,
      save,
      cancel: close,
      setError,
    })}</>);
    const editor = screen.getByLabelText('Edit date');

    fireEvent.change(editor, { target: { value: '' } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect(setError).toHaveBeenLastCalledWith('Select a valid date.');
    expect(onPatch).not.toHaveBeenCalled();

    fireEvent.change(editor, { target: { value: '2026-08-20' } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect(onPatch).toHaveBeenCalledExactlyOnceWith(dateRow, { date: '2026-08-20' });
  });

  it('enables inline category dropdown editing scoped to the row program', () => {
    const categoryRow = makeHoursItem({ id: 'entry-1', programId: 'program-1', category: 'meeting', categoryLabel: 'Meeting' });
    const onPatch = vi.fn<Parameters<typeof useHoursTable>[0]['actions']['patch']>().mockResolvedValue(categoryRow);
    const close = vi.fn();
    const save = vi.fn(async (persist: () => Promise<void>) => { await persist(); return true; });
    const setError = vi.fn();
    useProgramCategoryReferences.mockReturnValue({
      data: [
        { id: 'meeting', name: 'Meeting' },
        { id: 'planning_prep', name: 'Planning & Prep' },
      ],
      isLoading: false,
      error: null,
    });
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      staff: [writable],
      actions: { ...defaultActions, patch: onPatch },
    }));
    const categoryColumn = result.current.find(column => column.id === 'category')!;
    expect(categoryColumn.cellInteraction?.canEdit?.(categoryRow)).toBe(true);

    render(<>{categoryColumn.cellInteraction?.renderEditor?.({
      row: categoryRow,
      disabled: false,
      save,
      cancel: close,
      setError,
    })}</>);

    expect(useProgramCategoryReferences).toHaveBeenCalledWith('program-1');
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Planning & Prep' }));
    expect(onPatch).toHaveBeenCalledExactlyOnceWith(categoryRow, { category: 'planning_prep' });
  });

  it('keeps the category editor focusable and dismissible with Escape when category lookup fails', () => {
    const categoryRow = makeHoursItem({ id: 'entry-1', programId: 'program-1', category: 'meeting', categoryLabel: 'Meeting' });
    const cancel = vi.fn();
    useProgramCategoryReferences.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('lookup failed'),
    });
    const { result } = renderHook(() => useHoursTable({
      canWrite: true,
      staff: [writable],
      actions: defaultActions,
    }));
    const categoryColumn = result.current.find(column => column.id === 'category')!;

    render(<>{categoryColumn.cellInteraction?.renderEditor?.({
      row: categoryRow,
      disabled: false,
      save: vi.fn(),
      cancel,
      setError: vi.fn(),
    })}</>);

    const menu = screen.getByRole('menu', { name: 'Edit category' });
    expect(menu).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load categories.');
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(cancel).toHaveBeenCalledExactlyOnceWith({ restoreFocus: true });
  });

});
