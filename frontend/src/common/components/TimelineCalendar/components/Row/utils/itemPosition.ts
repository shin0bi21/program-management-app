import type { DateRange } from '../../../../../utils/dateRange';
import type { CalendarPeriod } from '../../../types';

/** Anything carrying a calendar item, whose inclusive start and end decide its placement. */
interface ItemTarget {
  item: DateRange;
}

export interface PositionedItem<TTarget> {
  // Positioned item and its source
  target: TTarget;

  // Visible placement
  startIndex: number;
  endIndex: number;
  lane: number;
  laneCount: number;
}

type VisibleItem<TTarget> = Omit<PositionedItem<TTarget>, 'lane' | 'laneCount'>;
type LaneItem<TTarget> = Omit<PositionedItem<TTarget>, 'laneCount'>;

export type ItemDensity = 'normal' | 'compact' | 'dense';

/**
 * Produces the presentation density for a group's overlap lane count.
 * @example getItemDensity(7) // 'dense'; 5 or 6 lanes are 'compact', fewer are 'normal'
 */
export function getItemDensity(laneCount: number): ItemDensity {
  if (laneCount >= 7) return 'dense';
  if (laneCount >= 5) return 'compact';
  return 'normal';
}

/**
 * Places visible items in overlap lanes, clipping their columns to the visible periods while keeping
 * their original ranges.
 * @param targets - Items with inclusive start and end keys comparable with period keys.
 * @param periods - Visible periods, ordered by key.
 * @example An item starting before the visible periods gets startIndex 0 but keeps its original start.
 */
export function positionItems<TTarget extends ItemTarget>(
  targets: readonly TTarget[],
  periods: readonly CalendarPeriod[],
) {
  const visibleItems = clipVisibleItems(targets, periods);
  const laneItems = assignOverlapLanes(visibleItems);

  return addOverlapLaneCounts(laneItems);
}

/**
 * Clips visible indices and orders items by start, placing longer equal-start items first.
 * @example Mon–Tue and Mon–Mon items both start at index 0; the Mon–Tue item comes first.
 */
function clipVisibleItems<TTarget extends ItemTarget>(
  targets: readonly TTarget[],
  periods: readonly CalendarPeriod[],
) {
  return targets.flatMap(target => {
    const { start, end } = target.item;
    const startIndex = periods.findIndex(period => period.key >= start);
    let endIndex = -1;

    for (let index = periods.length - 1; index >= 0; index -= 1) {
      if (periods[index].key <= end) {
        endIndex = index;
        break;
      }
    }

    const isVisible = startIndex >= 0 && endIndex >= 0 && startIndex <= endIndex;

    return isVisible ? [{ target, startIndex, endIndex }] : [];
  }).sort((left, right) => left.startIndex - right.startIndex || right.endIndex - left.endIndex);
}

/**
 * Assigns the first free lane among items whose inclusive ranges overlap.
 * @example Mon–Tue and Mon–Mon items take lanes 0 and 1; a following Tue item reuses lane 1.
 */
function assignOverlapLanes<TTarget>(items: readonly VisibleItem<TTarget>[]) {
  const positioned: LaneItem<TTarget>[] = [];

  items.forEach(item => {
    const occupiedLanes = positioned
      .filter(prior => prior.endIndex >= item.startIndex)
      .map(prior => prior.lane);
    let lane = 0;

    while (occupiedLanes.includes(lane)) lane += 1;

    positioned.push({ ...item, lane });
  });

  return positioned;
}

/**
 * Gives every item the lane count of its connected overlap group.
 * @example Mon–Tue (lane 0), Mon–Mon (lane 1), and Tue (lane 1) form one group, so each gets laneCount 2.
 */
function addOverlapLaneCounts<TTarget>(items: readonly LaneItem<TTarget>[]) {
  const result: PositionedItem<TTarget>[] = [];
  let groupStart = 0;

  while (groupStart < items.length) {
    let groupEnd = groupStart + 1;
    let latestEnd = items[groupStart]!.endIndex;

    while (groupEnd < items.length && items[groupEnd]!.startIndex <= latestEnd) {
      latestEnd = Math.max(latestEnd, items[groupEnd]!.endIndex);
      groupEnd += 1;
    }

    const group = items.slice(groupStart, groupEnd);
    const laneCount = group.reduce((count, item) => Math.max(count, item.lane + 1), 0);

    group.forEach(item => result.push({ ...item, laneCount }));
    groupStart = groupEnd;
  }

  return result;
}
