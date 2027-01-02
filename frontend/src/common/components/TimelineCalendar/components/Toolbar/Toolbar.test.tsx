// This suite owns the shared calendar toolbar's week arrows, Today button, and live year label.
import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildDayPeriod } from '../../utils/periods';
import Toolbar from './Toolbar';

type ToolbarProps = ComponentProps<typeof Toolbar>;

const allPeriods = ['2026-08-19', '2026-08-20', '2026-08-21'].map(buildDayPeriod);

describe('Toolbar', () => {
  it('steps one week from the first visible day', () => {
    const { goToDate } = renderToolbar({ getFirstVisibleDate: () => '2026-10-05' });

    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    expect(goToDate).toHaveBeenLastCalledWith('2026-10-12');

    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(goToDate).toHaveBeenLastCalledWith('2026-09-28');
  });

  it('goes to the current date, even when it changed since the last render', () => {
    const { goToDate } = renderToolbar({ refreshDate: () => '2026-08-21' });

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));

    expect(goToDate).toHaveBeenCalledExactlyOnceWith('2026-08-21');
  });

  it('stays put when the current date has left the calendar', () => {
    const { goToDate } = renderToolbar({ refreshDate: () => '2026-08-22' });

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));

    expect(goToDate).not.toHaveBeenCalled();
  });

  it.each([
    ['2026-08-18', true],
    ['2026-08-19', false],
    ['2026-08-21', false],
    ['2026-08-22', true],
  ])('on %s sets Today disabled to %s', (today, disabled) => {
    renderToolbar({ today });

    expect(screen.getByRole('button', { name: 'Today' })).toHaveProperty('disabled', disabled);
  });

  it('shows the actions it is given', () => {
    renderToolbar({ actions: <button type="button">+ Add</button> });

    expect(screen.getByRole('button', { name: '+ Add' })).toBeInTheDocument();
  });

  it('shows the visible year', () => {
    renderToolbar({ year: 2027 });

    expect(screen.getByLabelText('Calendar year 2027')).toHaveTextContent('2027');
  });
});

/** Shows the toolbar for a calendar covering August 19–21, with today on August 20. */
function renderToolbar(overrides: Partial<ToolbarProps> = {}) {
  const goToDate = vi.fn<ToolbarProps['goToDate']>();

  render(
    <Toolbar
      year={2026}
      allPeriods={allPeriods}
      today="2026-08-20"
      refreshDate={() => '2026-08-20'}
      getFirstVisibleDate={() => '2026-08-19'}
      goToDate={goToDate}
      {...overrides}
    />,
  );

  return { goToDate };
}
