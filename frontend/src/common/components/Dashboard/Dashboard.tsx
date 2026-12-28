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
 * Keeps the dashboard's shell and actions mounted while its data changes.
 * @param props.children - Content or a message below the summary. Standard dashboards show emptyMessage when content is omitted.
 * @param props.details - Compact summary values with unique labels. A missing value displays an em dash.
 * @param props.loading - Replaces the content region with one centered loading status.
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
          {loading ? (
            <DashboardLoading label={loadingLabel} />
          ) : <>
            <dl className="details">
              {details.map(({ label, value, tone }) => {
                const color = tone && `text-${tone}`;

                return <div key={label}>
                  <dt className={color ?? 'text-muted'}>{label}</dt>
                  <dd className={color}>{value ?? '—'}</dd>
                </div>;
              })}
            </dl>
            {children}
          </>}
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
 * Renders an accessible spinner centered inside a dashboard's loading content area.
 * @example <div className="content"><DashboardLoading label="Loading notes…" /></div>
 */
export function DashboardLoading({ label = 'Loading dashboard data…' }: DashboardLoadingProps) {
  return (
    <div className="loading" role="status" aria-label={label}>
      <LoadingSpinner size="sm" />
    </div>
  );
}
