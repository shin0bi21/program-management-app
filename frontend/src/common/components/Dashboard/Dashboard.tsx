import type { ReactElement, ReactNode } from 'react';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import './Dashboard.css';

interface DashboardProps {
  title?: string;
  children?: ReactNode;
  emptyMessage?: string;
  className?: string;
  action?: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  details?: ReadonlyArray<{ label: string; value: ReactNode }>;
}

interface DashboardLoadingProps {
  label?: string;
}

interface DashboardGroupProps {
  ariaLabel: string;
  children: ReactNode;
}

/**
 * Keeps the dashboard's fixed-height shell and actions mounted while its data changes.
 * Optional details use a compact label/value layout with an accessible-only title and a fixed action beside scrolling data.
 * @param props.children - Dashboard content, or a selection or error message below details. Without details, nullish uses emptyMessage or "No data available.".
 * @param props.details - Optional values with unique labels for compact summaries; nullish values display an em dash. Use dashboard--short for 75px summaries.
 * @param props.loading - Replaces data with loading status, preserving the header/actions or detail labels.
 * @param props.action - Caller-owned actions; disable when their required data is unavailable.
 * @param props.className - Use dashboard--short for shared short sizing; CSS tokens own heights.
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
}: DashboardProps): ReactElement {
  return (
    <article className={['dashboard', details && 'dashboard--details', className].filter(Boolean).join(' ')} aria-busy={loading}>
      {details ? <>
        {title && <h2 className="dashboard__accessible-title">{title}</h2>}
        <div className="dashboard__compact-layout">
          <div className="dashboard__content">
            <dl className="dashboard__details">
              {details.map(({ label, value }) => <div key={label}>
                <dt>{label}</dt>
                <dd>{loading ? <DashboardLoading label={`Loading ${label.toLowerCase()}…`} /> : value ?? '—'}</dd>
              </div>)}
            </dl>
            {!loading && children}
          </div>
          {action && <div className="dashboard__compact-action">{action}</div>}
        </div>
      </> : <>
        {(title || action) && (
          <div className="dashboard__header">
            {title && <h2>{title}</h2>}
            {action}
          </div>
        )}
        <div className="dashboard__content">
          {loading ? (
            <DashboardLoading label={loadingLabel} />
          ) : (
            children ?? <p className="dashboard__empty">{emptyMessage ?? 'No data available.'}</p>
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
export function DashboardLoading({ label = 'Loading dashboard data…' }: DashboardLoadingProps): ReactElement {
  return (
    <div className="dashboard__loading" role="status" aria-label={label}>
      <LoadingSpinner size="sm" />
    </div>
  );
}

/**
 * Groups standalone dashboards in a named region outside PageContainer.
 * PageContainer supplies its own layout through dashboardContainer.
 * @example <DashboardGroup ariaLabel="Overview"><Dashboard title="Notes" /></DashboardGroup>
 */
export function DashboardGroup({
  ariaLabel,
  children,
}: DashboardGroupProps): ReactElement {
  return (
    <section className="dashboard-group" aria-label={ariaLabel}>
      {children}
    </section>
  );
}
