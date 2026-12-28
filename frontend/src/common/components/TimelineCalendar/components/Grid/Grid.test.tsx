import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TimelineCalendarContext, useTimelineCalendarContext } from '../../calendarContext';
import { makeCalendarContext } from '../../calendarTestUtils';
import { PERIOD_WIDTH, ROW_HEIGHT } from '../../types';
import { buildInitialDayPeriods } from '../../utils/periods';
import Grid from './Grid';

vi.mock('../Row/Row', () => ({
  default: function MockRow({ row, records, selected, selectedItemId }: ComponentProps<typeof import('../Row/Row').default>) {
    const { renderRow } = useTimelineCalendarContext();
    return <div role="row">
      {renderRow({ row })}:{records.map(record => record.id).join(',')}:{String(selected)}:{selectedItemId ?? 'none'}
    </div>;
  },
}));

describe('Grid', () => {
  it('maps each visible row to its records and selection', () => {
    const periods = buildInitialDayPeriods('2026-08-10', 2);
    const names: Record<string, string> = { 'staff-1': 'Alex', 'staff-2': 'Zoe' };
    const context = makeCalendarContext({
      periods,
      leadingPeriodWidth: PERIOD_WIDTH,
      rowHeader: 'Staff',
      renderRow: ({ row }) => names[row.id],
    });

    render(
      <TimelineCalendarContext.Provider value={context}>
        <Grid
          rows={[{ id: 'staff-1' }, { id: 'staff-2' }]}
          records={{ 'staff-1': [{ id: 'entry-1' }], 'staff-2': [{ id: 'task-1' }] }}
          selectedRowId="staff-2"
          selectedItemId="task-1"
          topSpacerHeight={2 * ROW_HEIGHT}
          bottomSpacerHeight={3 * ROW_HEIGHT}
        />
      </TimelineCalendarContext.Provider>,
    );

    expect(screen.getByText('Alex:entry-1:false:none')).toBeInTheDocument();
    expect(screen.getByText('Zoe:task-1:true:task-1')).toBeInTheDocument();
  });
});
