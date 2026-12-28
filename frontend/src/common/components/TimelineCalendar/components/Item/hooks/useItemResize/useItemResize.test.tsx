import { act, renderHook } from '@testing-library/react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ItemEnvironment, ItemInteractionState } from '../../../../calendarContext';
import { makeItemPlacement } from '../../../../calendarTestUtils';
import { PERIOD_WIDTH, ROW_HEADER_WIDTH } from '../../../../types';
import type { StartPointerSession } from '../../../../hooks/usePointerSession/usePointerSession';
import useItemResize from './useItemResize';

describe('item resize workflow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it.each([['touch', 0], ['mouse', 2]] as const)('ignores %s button %s while preventing move propagation', (pointerType, button) => {
    const fixture = setup();
    const { result } = renderHook(() => useItemResize('item-1', fixture.placement, fixture.hideDetails));
    const stopPropagation = vi.fn<Event['stopPropagation']>();
    result.current.endHandle?.onPointerDown?.({ ...fixture.event, pointerType, button, stopPropagation } as unknown as ReactPointerEvent<HTMLButtonElement>);
    expect(stopPropagation).toHaveBeenCalledOnce();
    expect(fixture.startPointerSession).not.toHaveBeenCalled();
  });

  it('resizes the end through preview and commit without changing its start', () => {
    const fixture = setup();
    const handle = document.createElement('button');
    fixture.source.appendChild(handle);
    const { result } = renderHook(() => useItemResize('item-1', fixture.placement, fixture.hideDetails));
    result.current.endHandle?.onPointerDown?.({ ...fixture.event, currentTarget: handle } as unknown as ReactPointerEvent<HTMLButtonElement>);
    const session = fixture.startPointerSession.mock.calls[0]![0];

    expect(session.captureElement).toBe(fixture.viewport);
    act(() => { session.onActivate(pointer('pointermove', periodCenter(2))); session.onMove(pointer('pointermove', periodCenter(2))); });
    expect(document.querySelector('.item-resize-preview')).toHaveTextContent('Calendar item');
    act(() => session.onEnd(pointer('pointerup', periodCenter(2))));

    expect(fixture.onResize).toHaveBeenCalledWith(expect.objectContaining({ nextRange: { start: '2026-08-19', end: '2026-08-21' }, edge: 'end' }));
    expect(fixture.suppressNextClick).toHaveBeenCalledOnce();
    expect(document.querySelector('.timeline-calendar-portal')).toBeNull();
  });

  it.each(['start', 'end'] as const)('skips an unchanged %s resize while suppressing its click', edge => {
    const fixture = setup();
    const handle = document.createElement('button');
    fixture.source.appendChild(handle);
    const { result } = renderHook(() => useItemResize('item-1', fixture.placement, fixture.hideDetails));
    const handleProps = edge === 'start' ? result.current.startHandle : result.current.endHandle;
    handleProps?.onPointerDown?.({ ...fixture.event, currentTarget: handle } as unknown as ReactPointerEvent<HTMLButtonElement>);
    const session = fixture.startPointerSession.mock.calls[0]![0];
    const originalX = edge === 'start' ? periodCenter(0) : periodCenter(1);

    act(() => {
      session.onActivate(pointer('pointermove', periodCenter(2)));
      session.onMove(pointer('pointermove', periodCenter(2)));
      session.onMove(pointer('pointermove', originalX));
      session.onEnd(pointer('pointerup', originalX));
    });

    expect(fixture.onResize).not.toHaveBeenCalled();
    expect(fixture.suppressNextClick).toHaveBeenCalledOnce();
    expect(document.querySelector('.timeline-calendar-portal')).toBeNull();
  });

  it('cancels without committing and cleans up its preview', () => {
    const fixture = setup();
    const handle = document.createElement('button');
    fixture.source.appendChild(handle);
    const { result } = renderHook(() => useItemResize('item-1', fixture.placement, fixture.hideDetails));
    result.current.endHandle?.onPointerDown?.({ ...fixture.event, currentTarget: handle } as unknown as ReactPointerEvent<HTMLButtonElement>);
    const session = fixture.startPointerSession.mock.calls[0]![0];
    act(() => { session.onActivate(pointer('pointermove')); session.onCancel('pointer-cancel'); });
    expect(fixture.onResize).not.toHaveBeenCalled();
    expect(document.querySelector('.timeline-calendar-portal')).toBeNull();
  });

  it.each([
    ['start', 'ArrowLeft', '2026-08-20', '2026-08-21', { start: '2026-08-19', end: '2026-08-21' }],
    ['start', 'ArrowRight', '2026-08-20', '2026-08-21', { start: '2026-08-21', end: '2026-08-21' }],
    ['end', 'ArrowLeft', '2026-08-20', '2026-08-21', { start: '2026-08-20', end: '2026-08-20' }],
    ['end', 'ArrowRight', '2026-08-20', '2026-08-21', { start: '2026-08-20', end: '2026-08-22' }],
    ['start', 'ArrowLeft', '2026-08-20', '2026-08-24', { start: '2026-08-19', end: '2026-08-24' }],
    ['start', 'ArrowRight', '2026-08-20', '2026-08-24', { start: '2026-08-21', end: '2026-08-24' }],
    ['end', 'ArrowLeft', '2026-08-17', '2026-08-21', { start: '2026-08-17', end: '2026-08-20' }],
    ['end', 'ArrowRight', '2026-08-17', '2026-08-21', { start: '2026-08-17', end: '2026-08-22' }],
  ] as const)('resizes the %s with %s', (edge, key, start, end, nextRange) => {
    const fixture = setup();
    const { periods } = fixture.placement.stateRef.current;
    fixture.placement.layout = {
      ...fixture.placement.layout,
      startsInWindow: start >= periods[0].key,
      endsInWindow: end <= periods[periods.length - 1].key,
    };
    Object.assign(fixture.placement.target.item, { start, end });
    const { result } = renderHook(() => useItemResize('item-1', fixture.placement, fixture.hideDetails));
    const handle = edge === 'start' ? result.current.startHandle : result.current.endHandle;
    const preventDefault = vi.fn<Event['preventDefault']>();
    handle?.onKeyDown?.({ key, preventDefault } as unknown as React.KeyboardEvent<HTMLButtonElement>);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(fixture.onResize).toHaveBeenCalledWith(expect.objectContaining({ originalRange: { start, end }, nextRange, edge }));
  });

  it.each([
    ['start', 'ArrowLeft', '2026-08-19', '2026-08-20'],
    ['end', 'ArrowRight', '2026-08-20', '2026-08-22'],
    ['start', 'ArrowRight', '2026-08-20', '2026-08-20'],
    ['end', 'ArrowLeft', '2026-08-20', '2026-08-20'],
    ['start', 'ArrowLeft', '2026-08-19', '2026-08-24'],
    ['end', 'ArrowRight', '2026-08-17', '2026-08-22'],
  ] as const)('keeps %s inside valid bounds for %s', (edge, key, start, end) => {
    const fixture = setup();
    Object.assign(fixture.placement.target.item, { start, end });
    const { result } = renderHook(() => useItemResize('item-1', fixture.placement, fixture.hideDetails));
    const handle = edge === 'start' ? result.current.startHandle : result.current.endHandle;
    handle?.onKeyDown?.({ key, preventDefault: vi.fn() } as unknown as React.KeyboardEvent<HTMLButtonElement>);
    expect(fixture.onResize).not.toHaveBeenCalled();
  });

  it('omits clipped, disabled, and standalone handles', () => {
    const fixture = setup();
    fixture.placement.layout.startsInWindow = false;
    const { result, rerender } = renderHook(({ value }) => useItemResize('item-1', value, fixture.hideDetails), { initialProps: { value: fixture.placement as typeof fixture.placement | undefined } });
    expect(result.current.startHandle).toBeUndefined();
    expect(result.current.endHandle).toBeDefined();
    rerender({ value: makeItemPlacement({ resizable: false }) });
    expect(result.current.endHandle).toBeUndefined();
    rerender({ value: undefined });
    expect(result.current.startHandle).toBeUndefined();
    expect(result.current.endHandle).toBeUndefined();
  });
});

function setup() {
  const viewport = document.createElement('div');
  const row = document.createElement('div');
  row.dataset.rowId = 'row-2';
  const source = document.createElement('div');
  source.textContent = 'Calendar item';
  row.appendChild(source);
  viewport.appendChild(row);
  document.body.appendChild(viewport);
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => row });
  vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 400));
  vi.spyOn(source, 'getBoundingClientRect').mockReturnValue(new DOMRect(ROW_HEADER_WIDTH, 50, 2 * PERIOD_WIDTH, 30));
  const startPointerSession = vi.fn<StartPointerSession>(() => true);
  const hideDetails = vi.fn<Parameters<typeof useItemResize>[2]>();
  const onResize = vi.fn<NonNullable<ItemInteractionState['onItemResize']>>();
  const suppressNextClick = vi.fn<ItemEnvironment['onClickSuppressionRequest']>();
  const rows = [{ id: 'row-1' }, { id: 'row-2' }];
  const placement = makeItemPlacement({ resizable: true });
  Object.assign(placement.stateRef.current, { rows, onItemResize: onResize });
  placement.environment = { ...placement.environment, viewportRef: { current: viewport }, onPointerSessionRequest: startPointerSession, onClickSuppressionRequest: suppressNextClick };
  const event = {
    button: 0, pointerType: 'mouse', pointerId: 7, clientX: periodCenter(0), clientY: 60,
    currentTarget: source, stopPropagation: vi.fn(),
  } as unknown as ReactPointerEvent<HTMLDivElement>;
  return { placement, viewport, source, startPointerSession, hideDetails, onResize, suppressNextClick, event };
}

/** Finds the pointer position over the middle of a period. @example periodCenter(0) // middle of August 19 */
function periodCenter(index: number) {
  return ROW_HEADER_WIDTH + (index + 0.5) * PERIOD_WIDTH;
}

function pointer(type: string, x = periodCenter(0), y = 60): PointerEvent {
  return Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: 7 }) as PointerEvent;
}
