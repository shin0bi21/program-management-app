import Button from '../Button/Button';
import './UnavailableState.css';

interface UnavailableStateProps {
  title: string;
  onRetry?: () => void;
  compact?: boolean;
}

/**
 * Shows that content could not load, with an optional Retry button.
 * @param props.onRetry - Starts another load; the caller manages its pending state and failures.
 * @example <UnavailableState title="Tasks unavailable" onRetry={retryTasks} />
 */
export default function UnavailableState({
  title,
  onRetry,
  compact = false,
}: UnavailableStateProps) {
  return <div className={`unavailable-state${compact ? ' unavailable-state--compact' : ''}`}>
    <strong>{title}</strong>
    <p>Refresh to try loading this content again.</p>
    {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button>}
  </div>;
}
