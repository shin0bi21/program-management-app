import { act, renderHook } from '@testing-library/react';
import { useTable } from '@tanstack/react-table';
import type { KeyboardEvent, PointerEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { TABLE_FEATURES } from '../../table.utils';
import useTableResize from './useTableResize';

describe('useTableResize', () => {
  it('commits from rendered widths, keeps hidden widths, and includes scrolling since the gesture began', () => {
    const { commit, viewport } = setup();
    act(() => document.dispatchEvent(pointerEvent('pointermove', { clientX: 180, pointerId: 1 })));
    expect(commit).not.toHaveBeenCalled();

    viewport.scrollLeft = 20;
    act(() => viewport.dispatchEvent(new Event('scroll')));
    act(() => document.dispatchEvent(pointerEvent('pointerup', { clientX: 180, pointerId: 1 })));

    expect(commit).toHaveBeenCalledExactlyOnceWith({ name: 290, status: 280.5, hidden: 280 });
  });

  it('prevents keyboard shrinking below the width that keeps visible columns filling the viewport', () => {
    const { commit, result, button } = setup({ viewportWidth: 600 });
    act(() => result.current.resize.resizeByStep(result.current.header, {
      key: 'ArrowLeft',
      preventDefault: vi.fn(),
      currentTarget: button,
    } as unknown as KeyboardEvent<HTMLButtonElement>));

    expect(commit).toHaveBeenCalledExactlyOnceWith({ name: 319.5, status: 280.5, hidden: 280 });
  });

  it.each(['escape', 'blur', 'pointercancel', 'disable', 'unmount'])('discards the drag on %s and removes native drag listeners', reason => {
    const { commit, result, rerender, unmount } = setup();
    act(() => {
      if (reason === 'escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      if (reason === 'blur') window.dispatchEvent(new Event('blur'));
      if (reason === 'pointercancel') document.dispatchEvent(pointerEvent('pointercancel', { pointerId: 1 }));
      if (reason === 'disable') rerender({ enabled: false });
      if (reason === 'unmount') unmount();
    });
    act(() => {
      document.dispatchEvent(pointerEvent('pointermove', { clientX: 250, pointerId: 1 }));
      document.dispatchEvent(pointerEvent('pointerup', { clientX: 250, pointerId: 1 }));
    });

    expect(commit).not.toHaveBeenCalled();
    if (reason !== 'unmount') {
      expect(result.current.resize.guide).toBeUndefined();
      expect(result.current.resize.isResizing).toBe(false);
    }
  });
});

function pointerEvent(type: string, init: { clientX?: number; pointerId: number }) {
  const event = new MouseEvent(type, { clientX: init.clientX });
  Object.defineProperty(event, 'pointerId', { value: init.pointerId });
  return event;
}

/**
 * Starts a pointer drag on Name in a header row that renders Name at 240px and Status at 280.5px,
 * with a saved width for a hidden column.
 * @example const { commit, rerender } = setup(); rerender({ enabled: false }); // turns resizing off mid-drag
 */
function setup({ viewportWidth = 0 }: { viewportWidth?: number } = {}) {
  const commit = vi.fn<NonNullable<Parameters<typeof useTableResize>[0]['onCommit']>>();
  const viewport = document.createElement('div');
  const row = document.createElement('tr');
  const nameCell = document.createElement('th');
  const statusCell = document.createElement('th');
  const button = document.createElement('button');
  nameCell.append(button);
  row.append(nameCell, statusCell);
  viewport.append(row);
  vi.spyOn(nameCell, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 240 } as DOMRect);
  vi.spyOn(statusCell, 'getBoundingClientRect').mockReturnValue({ left: 240, width: 280.5 } as DOMRect);
  const { result, rerender, unmount } = renderHook(({ enabled }) => {
    const resize = useTableResize({
      viewportRef: { current: viewport },
      widths: { name: 150, hidden: 280 },
      viewportWidth,
      onCommit: commit,
      enabled,
    });
    const table = useTable({
      features: TABLE_FEATURES,
      data: [],
      columns: [{ id: 'name', size: 150 }, { id: 'status', size: 150 }],
      enableColumnResizing: true,
    });
    return { resize, header: table.getHeaderGroups()[0].headers[0] };
  }, { initialProps: { enabled: true } });
  act(() => result.current.resize.startResize(result.current.header, {
    type: 'pointerdown',
    isPrimary: true,
    pointerId: 1,
    button: 0,
    clientX: 150,
    currentTarget: button,
    preventDefault: vi.fn(),
  } as unknown as PointerEvent<HTMLButtonElement>));

  return { result, commit, rerender, unmount, viewport, button };
}
