import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TimelineCalendarContext, useTimelineCalendarContext, type TimelineCalendarContextValue } from '../../calendarContext';
import { makeCalendarContext } from '../../calendarTestUtils';
import { buildInitialDayPeriods } from '../../utils/periods';
import Grid from './Grid';

vi.mock('../Row/Row', () => ({
  default: function MockRow({ row, rowIndex, items, selected, selectedItemId }: ComponentProps<typeof import('../Row/Row').default>) {
    const { renderRow, getItemId } = useTimelineCalendarContext();
    return <div role="row">
      {renderRow({ row, index: rowIndex })}:{rowIndex}:{items.map(getItemId).join(',')}:{String(selected)}:{selectedItemId ?? 'none'}
    </div>;
  },
}));

type StaffRow = { id: string; name: string };
type StaffItem = { id: string };

describe('Grid', () => {
  it('maps each visible row to its data, selection, and virtual offset', () => {
    const periods = buildInitialDayPeriods('2026-08-10', 2);
    const context = makeCalendarContext<StaffRow, StaffItem>({
      periods,
      leadingPeriodWidth: 145,
      gridColumns: '125px 145px repeat(2, 145px)',
      rowHeight: 92,
      rowHeader: 'Staff',
      getRowId: vi.fn(row => row.id),
      getItemId: item => item.id,
      getItemRange: () => ({ start: periods[0].key, end: periods[0].key }),
      renderRow: ({ row }) => row.name,
    });

    render(
      <TimelineCalendarContext.Provider value={context as TimelineCalendarContextValue}>
        <Grid
          rows={[{ id: 'staff-1', name: 'Alex' }, { id: 'staff-2', name: 'Zoe' }]}
          firstRowIndex={4}
          items={{ 'staff-1': [{ id: 'entry-1' }], 'staff-2': [{ id: 'task-1' }] }}
          selectedRowId="staff-2"
          selectedItemId="task-1"
          topSpacerHeight={184}
          bottomSpacerHeight={276}
        />
      </TimelineCalendarContext.Provider>,
    );

    expect(screen.getByText('Alex:4:entry-1:false:none')).toBeInTheDocument();
    expect(screen.getByText('Zoe:5:task-1:true:task-1')).toBeInTheDocument();
  });
});
