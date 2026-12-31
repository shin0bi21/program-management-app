import type { ReactNode } from 'react';
import { getErrorMessage } from '../../../http/errors';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import MessageOverlay from '../MessageOverlay/MessageOverlay';
import './Dashboard.css';

interface DashboardDetail {
  label: string;
  value: ReactNode;
  tone?: 'info' | 'warning' | 'danger';
}

interface DashboardError {
  message: string;
  cause: unknown;
  retry: () => void;
}

interface DashboardProps {
  title?: string;
  children?: ReactNode;
  emptyMessage?: string;
  className?: string;
  action?: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  error?: DashboardError;
  details?: readonly DashboardDetail[];
}

/**
 * Keeps the dashboard's shell and actions mounted while its data loads, fails, or changes.
 * @param props.children - Loaded content. Omit it when there is nothing to show.
 * @param props.emptyMessage - Explains missing content, such as nothing selected or no records. Hidden after a failed load.
 * @param props.loading - Replaces the content region with one centered loading status.
 * @param props.error - Failed load, shown with its reason and Retry while `cause` is set. Content already loaded stays visible.
 * @param props.details - Compact summary values with unique labels. A missing value displays an em dash.
 * @param props.action - Caller-owned actions; disable when their required data is unavailable.
 * @param props.className - Scope styles owned by the caller.
 * @example <Dashboard title="Notes" loading={query.isLoading} error={{ message: 'Notes unavailable', cause: query.error, retry: query.refetch }} emptyMessage="No notes.">{content}</Dashboard>
 */
export function Dashboard({
  title,
  children,
  emptyMessage,
  className,
  action,
  loading = false,
  loadingLabel = 'Loading dashboard data…',
  error,
  details,
}: DashboardProps) {
  const classes = className ? `dashboard ${className}` : 'dashboard';
  // A failed load isn't an empty one, so "No notes." never shows next to its error.
  const showEmptyMessage = emptyMessage && children == null && !error?.cause;

  const content = <div className="content">
    {loading ? (
      <div className="loading" role="status" aria-label={loadingLabel}>
        <LoadingSpinner size="sm" />
      </div>
    ) : <>
      {details && <dl className="details">
        {details.map(({ label, value, tone }) => {
          const color = tone && `text-${tone}`;

          return <div key={label}>
            <dt className={color ?? 'text-muted'}>{label}</dt>
            <dd className={color}>{value ?? '—'}</dd>
          </div>;
        })}
      </dl>}
      {children}
      {showEmptyMessage && <p className="empty">{emptyMessage}</p>}
      {error?.cause ? <MessageOverlay messages={[{
        message: error.message,
        details: getErrorMessage(error.cause),
        action: { label: 'Retry', onClick: error.retry },
      }]} /> : null}
    </>}
  </div>;

  return (
    <article className={classes} aria-label={details ? title : undefined} aria-busy={loading}>
      {details ? <>
        {content}
        {action && <div className="actions">{action}</div>}
      </> : <>
        {(title || action) && (
          <div className="header">
            {title && <h2>{title}</h2>}
            {action}
          </div>
        )}
        {content}
      </>}
    </article>
  );
}
