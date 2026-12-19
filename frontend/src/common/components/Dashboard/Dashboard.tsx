import type { ReactNode } from 'react';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import './Dashboard.css';

interface DashboardDetail {
  label: string;
  value: ReactNode;
  tone?: 'info' | 'warning' | 'danger';
}

interface DashboardProps {
  title?: string;
  children?: ReactNode;
  emptyMessage?: string;
  className?: string;
  action?: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  details?: readonly DashboardDetail[];
}

interface DashboardLoadingProps {
  label?: string;
}

/**
 * Keeps the dashboard's fixed-height shell and actions mounted while its data changes.
 * Detail cards keep their accessible name and metric labels available while values load.
 * @param props.children - Content or a message below the summary. Standard dashboards show emptyMessage when content is omitted.
 * @param props.details - Compact summary values with unique labels. A missing value displays an em dash.
 * @param props.loading - Replaces data with loading status, preserving the header/actions or detail labels.
 * @param props.action - Caller-owned actions; disable when their required data is unavailable.
 * @param props.className - Scope styles owned by the caller.
 * @example <Dashboard title="Notes" loading={hasTarget && query.isLoading} action={addNote}>{content}</Dashboard>
 */
export function Dashboard({
  title,
  children,
  emptyMessage,
  className,
  action,
  loading = false,
  loadingLabel,
  details,
}: DashboardProps) {
  const classes = className ? `dashboard ${className}` : 'dashboard';

  return (
    <article className={classes} aria-label={details ? title : undefined} aria-busy={loading}>
      {details ? <>
        <div className="content">
          <dl>
            {details.map(({ label, value, tone }) => {
              const color = tone && `text-${tone}`;

              return <div key={label}>
                <dt className={color ?? 'text-muted'}>{label}</dt>
                <dd className={color}>{loading ? <DashboardLoading label={`Loading ${label.toLowerCase()}…`} /> : value ?? '—'}</dd>
              </div>;
            })}
          </dl>
          {!loading && children}
        </div>
        {action && <div className="actions">{action}</div>}
      </> : <>
        {(title || action) && (
          <div className="header">
            {title && <h2>{title}</h2>}
            {action}
          </div>
        )}
        <div className="content">
          {loading ? (
            <DashboardLoading label={loadingLabel} />
          ) : (
            children ?? <p className="empty">{emptyMessage ?? 'No data available.'}</p>
          )}
        </div>
      </>}
    </article>
  );
}

/**
 * Renders an accessible spinner in a dashboard metric while its label stays visible.
 * @example <dd>{loading ? <DashboardLoading label="Loading hours…" /> : hours}</dd>
 */
export function DashboardLoading({ label = 'Loading dashboard data…' }: DashboardLoadingProps) {
  return (
    <div className="loading" role="status" aria-label={label}>
      <LoadingSpinner size="sm" />
    </div>
  );
}
