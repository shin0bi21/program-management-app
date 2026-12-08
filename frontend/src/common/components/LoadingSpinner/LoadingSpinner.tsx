import './LoadingSpinner.css';

type LoadingSpinnerProps = {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
};

/**
 * Renders a decorative reduced-motion-aware spinner with optional visible label text.
 * The parent owns live status semantics when an announcement is needed.
 * @example <div role="status"><LoadingSpinner label="Loading rows…" /></div>
 */
export default function LoadingSpinner({ size = 'md', label }: LoadingSpinnerProps) {
  const spinner = (
    <span
      className={`loading-spinner loading-spinner--${size}`}
      aria-hidden="true"
    />
  );

  return label ? (
    <span className="loading-spinner-label">
      {spinner}
      <span>{label}</span>
    </span>
  ) : spinner;
}
