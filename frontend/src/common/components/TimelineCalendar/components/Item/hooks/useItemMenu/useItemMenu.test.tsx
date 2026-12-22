import type { MouseEvent } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import useItemMenu from './useItemMenu';

const click = { clientX: 0 } as MouseEvent<HTMLButtonElement>;

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('hides details without opening a menu for an item with no actions', () => {
  const props = options(false);
  const { result } = renderHook(() => useItemMenu(props));

  act(() => result.current.onClick(click));
  expect(props.hideDetails).toHaveBeenCalledOnce();
  expect(result.current.isOpen).toBe(false);
});

it('toggles the anchored item menu and exposes touch detail discovery', () => {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const { result } = renderHook(() => useItemMenu(options()));

  act(() => result.current.onClick(click));
  expect(result.current.isOpen).toBe(true);
  expect(result.current.showTouchDetails).toBe(true);
  act(() => result.current.onClick(click));
  expect(result.current.isOpen).toBe(false);
});

it('closes the menu and stops item activation before running actions or showing details', () => {
  const props = options();
  const { result } = renderHook(() => useItemMenu(props));
  const stopPropagation = vi.fn<Event['stopPropagation']>();
  const event = { stopPropagation } as unknown as MouseEvent<HTMLButtonElement>;
  const action = vi.fn<Parameters<ReturnType<typeof useItemMenu>['runAction']>[1]>();

  act(() => result.current.onClick(click));
  act(() => result.current.runAction(event, action));
  expect(result.current.isOpen).toBe(false);
  expect(action).toHaveBeenCalledOnce();
  act(() => result.current.onClick(click));
  act(() => result.current.viewDetails(event));
  expect(result.current.isOpen).toBe(false);
  expect(props.showDetails).toHaveBeenCalledOnce();
  expect(stopPropagation).toHaveBeenCalledTimes(2);
});

function options(hasActions = true) {
  const trigger = document.createElement('button');
  document.body.appendChild(trigger);
  return { triggerRef: { current: trigger }, hasActions, hideDetails: vi.fn(), showDetails: vi.fn() };
}
