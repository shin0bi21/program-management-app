import { expect, it, vi } from 'vitest';
import { getVisibleItemAnchor } from './getVisibleItemAnchor';

it('anchors a ranged item to the hovered period while retaining its vertical bounds', () => {
  const row = document.createElement('div');
  row.dataset.rowId = 'row-1';
  const cell = document.createElement('div');
  cell.dataset.period = '2026-08-19';
  const item = document.createElement('button');
  row.append(cell, item);
  vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue(new DOMRect(150, 0, 150, 150));
  vi.spyOn(item, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 10, 300, 26));

  const anchor = getVisibleItemAnchor(item, 180);
  expect(anchor).toEqual(new DOMRect(150, 10, 150, 26));
  expect(getVisibleItemAnchor(item, 0)).toEqual(new DOMRect(100, 10, 300, 26));
  expect(getVisibleItemAnchor(null)).toBeNull();
});
