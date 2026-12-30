import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useListItems } from './useListItems';

const options = Array.from({ length: 120 }, (_, index) => ({
  id: String(index),
  label: `Option ${index + 1}`,
}));

it('starts with 25 items in each direction around anchorId and expands both ways on scroll', () => {
  const { result } = renderHook(() => useListItems({
    options,
    anchorId: '50',
  }));
  const container = document.createElement('div');
  Object.defineProperties(container, {
    clientHeight: { value: 100 },
    scrollHeight: { value: 1000 },
  });
  Object.assign(result.current.containerRef, { current: container });

  expect(result.current.start).toBe(25);
  expect(result.current.items).toEqual(options.slice(25, 76));

  container.scrollTop = 0;
  act(() => result.current.handleScroll());
  expect(result.current.start).toBe(0);
  expect(result.current.items).toEqual(options.slice(0, 76));

  container.scrollTop = 900;
  act(() => result.current.handleScroll());
  expect(result.current.start).toBe(0);
  expect(result.current.items).toEqual(options.slice(0, 101));
});

it('expands to include an off-window keyboard index', () => {
  const { result } = renderHook(() => useListItems({
    options,
    anchorId: '50',
  }));

  act(() => result.current.ensureIndexVisible(119));
  expect(result.current.items[result.current.items.length - 1]).toBe(options[119]);

  act(() => result.current.ensureIndexVisible(0));
  expect(result.current.start).toBe(0);
  expect(result.current.items[0]).toBe(options[0]);
});

it('resets to index 0 when searching and re-centers around anchorId when cleared', () => {
  const { result } = renderHook(() => useListItems({
    options,
    anchorId: '60',
  }));

  act(() => result.current.setSearch('Option 120'));
  expect(result.current.items).toEqual([options[119]]);

  act(() => result.current.setSearch(''));
  expect(result.current.start).toBe(35);
  expect(result.current.items).toEqual(options.slice(35, 86));
});

it('reveals forward batches of 25 without an anchor and respects searchEnabled', () => {
  const { result, rerender } = renderHook(
    props => useListItems(props),
    { initialProps: { options, searchEnabled: false } },
  );

  expect(result.current.start).toBe(0);
  expect(result.current.items).toHaveLength(25);

  act(() => result.current.setSearch('Option 120'));
  expect(result.current.items).toHaveLength(25);

  act(() => result.current.loadNext());
  expect(result.current.items).toHaveLength(50);

  rerender({ options, searchEnabled: true });
  expect(result.current.items).toEqual([options[119]]);

  act(() => result.current.setSearch(''));
  expect(result.current.items).toHaveLength(25);
});

it('shows options added to a short list while it is open', () => {
  const { result, rerender } = renderHook(
    props => useListItems(props),
    { initialProps: { options: options.slice(0, 8) } },
  );
  expect(result.current.items).toHaveLength(8);

  rerender({ options: options.slice(0, 9) });
  expect(result.current.items).toEqual(options.slice(0, 9));
});
