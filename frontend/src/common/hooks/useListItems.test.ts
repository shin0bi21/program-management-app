import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useListItems } from './useListItems';

const options = Array.from({ length: 120 }, (_, index) => ({
  id: String(index),
  label: `Option ${index + 1}`,
}));

it('starts with 25 items in each direction around anchorId and expands both ways', () => {
  const { result } = renderHook(() => useListItems({
    options,
    dynamicItems: true,
    anchorId: '50',
  }));

  expect(result.current.start).toBe(25);
  expect(result.current.end).toBe(76);
  expect(result.current.items).toHaveLength(51);
  expect(result.current.hasMoreBefore).toBe(true);
  expect(result.current.hasMoreAfter).toBe(true);

  act(() => result.current.loadMoreBefore());
  expect(result.current.start).toBe(0);
  expect(result.current.end).toBe(76);
  expect(result.current.hasMoreBefore).toBe(false);

  act(() => result.current.loadMoreAfter());
  expect(result.current.start).toBe(0);
  expect(result.current.end).toBe(101);
  expect(result.current.hasMoreAfter).toBe(true);
});

it('expands to include an off-window keyboard index', () => {
  const { result } = renderHook(() => useListItems({
    options,
    dynamicItems: true,
    anchorId: '50',
  }));

  act(() => result.current.ensureIndexVisible(119));
  expect(result.current.end).toBe(120);
  expect(result.current.items[result.current.items.length - 1]).toBe(options[119]);

  act(() => result.current.ensureIndexVisible(0));
  expect(result.current.start).toBe(0);
  expect(result.current.items[0]).toBe(options[0]);
});

it('resets to index 0 when searching and re-centers around anchorId when cleared', () => {
  const { result } = renderHook(() => useListItems({
    options,
    dynamicItems: true,
    anchorId: '60',
  }));

  act(() => result.current.setSearch('Option 120'));
  expect(result.current.items).toEqual([options[119]]);

  act(() => result.current.setSearch(''));
  expect(result.current.start).toBe(35);
  expect(result.current.end).toBe(86);
  expect(result.current.items).toHaveLength(51);
});

it('reveals forward batches of 25 without an anchor and respects searchEnabled and dynamicItems', () => {
  const { result, rerender } = renderHook(
    props => useListItems(props),
    { initialProps: { options, dynamicItems: true, searchEnabled: false } },
  );

  expect(result.current.start).toBe(0);
  expect(result.current.items).toHaveLength(25);

  act(() => result.current.setSearch('Option 120'));
  expect(result.current.items).toHaveLength(25);

  act(() => result.current.loadMoreAfter());
  expect(result.current.items).toHaveLength(50);

  rerender({ options, dynamicItems: false, searchEnabled: true });
  expect(result.current.items).toEqual([options[119]]);

  act(() => result.current.setSearch(''));
  expect(result.current.items).toHaveLength(120);
  expect(result.current.hasMoreAfter).toBe(false);
});
