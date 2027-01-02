import './LoadingSpinner.css';

/**
 * Shows the app's standard loading state: a centered spinner beside its message, announced to screen readers.
 * It fills the space its parent gives it, so parents add layout only to cover or reserve an area.
 * @param props.label - What is loading, shown and announced.
 * @param props.inline - Lines up with surrounding text, for parents that already have their own padding.
 * @example <LoadingSpinner label="Loading notes…" />
 */
export default function LoadingSpinner({ label = 'Loading…', inline = false }: { label?: string; inline?: boolean }) {
  return (
    <div className={inline ? 'loading-spinner inline' : 'loading-spinner'} role="status">
      <span className="circle" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
