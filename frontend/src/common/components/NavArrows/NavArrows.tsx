import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import Button from '../Button/Button';
import './NavArrows.css';

export interface NavArrowsProps {
  label: string;
  onPrevious?: () => void;
  onNext?: () => void;
}

/**
 * Displays a joined pair of arrows for moving between pages, weeks, or other steps.
 * @param props.label - What one step moves by, such as "page" for Previous page.
 * @param props.onPrevious - Goes back one step; leave out to turn the left arrow off.
 * @param props.onNext - Goes forward one step; leave out to turn the right arrow off.
 * @example <NavArrows label="page" onPrevious={goBack} /> // on the last page, so Next page is off
 */
export default function NavArrows({ label, onPrevious, onNext }: NavArrowsProps) {
  return <div className="nav-arrows">
    <Button icon variant="secondary" aria-label={`Previous ${label}`} disabled={!onPrevious} onClick={onPrevious}>
      <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
    </Button>
    <Button icon variant="secondary" aria-label={`Next ${label}`} disabled={!onNext} onClick={onNext}>
      <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
    </Button>
  </div>;
}
