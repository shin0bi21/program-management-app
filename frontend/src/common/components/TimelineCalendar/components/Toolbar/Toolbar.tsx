import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';

interface ToolbarProps {
  year: number;

  onToday: () => void;
  todayDisabled: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

/**
 * Shows the visible year, the previous and next arrows, and the Today button; callers enforce navigation bounds.
 * @example <Toolbar year={2026} onToday={goToToday} todayDisabled onPrevious={goBack} onNext={goForward} /> // disabled Today button
 */
export default function Toolbar({ year, onToday, todayDisabled, onPrevious, onNext }: ToolbarProps) {
  return (
    <div className="header" aria-label="Calendar navigation">
      <div className="nav-arrows">
        <button type="button" className="nav-arrow" aria-label="Previous" onClick={onPrevious}>
          <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
        </button>
        <button type="button" className="nav-arrow" aria-label="Next" onClick={onNext}>
          <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
        </button>
      </div>
      <button type="button" className="today" onClick={onToday} disabled={todayDisabled}>
        Today
      </button>
      <span className="year" aria-label={`Calendar year ${year}`} aria-live="polite">
        {year}
      </span>
    </div>
  );
}
