import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import type { CalendarPeriod } from '../../types';
import { addDays } from '../../utils/periods';

const NAVIGATION_DAYS = 7;

interface ToolbarProps {
  year: number;
  allPeriods: readonly CalendarPeriod[];
  today: string;
  refreshDate: () => string;
  getFirstVisibleDate: () => string;
  goToDate: (date: string) => void;
}

/**
 * Displays the visible year with controls that move the calendar one week or to today.
 * @param props.allPeriods - Every day the calendar can show; Today is disabled when they exclude it.
 * @param props.refreshDate - Rechecks the clock and returns the current date.
 * @param props.getFirstVisibleDate - Reads the leftmost visible day, which the arrows step from.
 * @param props.goToDate - Scrolls to a date, stopping at the applied range.
 * @example After scrolling to October 5, the next arrow goes to October 12.
 */
export default function Toolbar({ year, allPeriods, today, refreshDate, getFirstVisibleDate, goToDate }: ToolbarProps) {
  /** Reports whether the calendar has a column for a date. @example isInCalendar('2026-08-19') // true in August */
  function isInCalendar(date: string) {
    return date >= allPeriods[0].start && date < allPeriods[allPeriods.length - 1].end;
  }

  /**
   * Goes to the current date, unless it left the calendar since the last render.
   * @example Clicking just after midnight goes to the new day.
   */
  function goToToday() {
    const currentDate = refreshDate();
    if (isInCalendar(currentDate)) goToDate(currentDate);
  }

  return (
    <div className="header" aria-label="Calendar navigation">
      <div className="nav-arrows">
        <button
          type="button"
          className="nav-arrow"
          aria-label="Previous"
          onClick={() => goToDate(addDays(getFirstVisibleDate(), -NAVIGATION_DAYS))}
        >
          <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="nav-arrow"
          aria-label="Next"
          onClick={() => goToDate(addDays(getFirstVisibleDate(), NAVIGATION_DAYS))}
        >
          <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
        </button>
      </div>
      <button type="button" className="today" onClick={goToToday} disabled={!isInCalendar(today)}>
        Today
      </button>
      <span className="year" aria-label={`Calendar year ${year}`} aria-live="polite">
        {year}
      </span>
    </div>
  );
}
