import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { getErrorMessage } from '../../../http/errors';
import Button from '../Button/Button';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import MessageOverlay, { type MessageValue } from '../MessageOverlay/MessageOverlay';
import './Dashboard.css';

interface DashboardDetail {
  label: string;
  value: ReactNode;
  tone?: 'info' | 'warning' | 'danger';
  /** Opens what the value sums up; leave out while there is nothing to open. */
  onClick?: () => void;
}

interface DashboardAction {
  label: string;
  /** Says what a short label acts on, such as "View notes" for View. */
  ariaLabel?: string;
  disabled?: boolean;
  onClick: () => void;
}

interface DashboardNavigation {
  /** What the arrows move between, such as "cycle" for Previous cycle. */
  label: string;
  onPrevious?: () => void;
  onNext?: () => void;
}

interface DashboardError {
  message: string;
  cause: unknown;
  retry: () => void;
}

interface DashboardProps {
  title: string;
  details?: readonly DashboardDetail[];
  emptyMessage?: string;
  navigation?: DashboardNavigation;
  actions?: readonly (DashboardAction | false)[];
  loading?: boolean;
  loadingLabel?: string;
  error?: DashboardError;
}

/**
 * Shows a selected record's summary values beside its actions, at one short height on every page.
 * Keeps its shell and actions mounted while its data loads, fails, or changes.
 * @param props.title - Names the dashboard for screen readers.
 * @param props.details - Summary values with unique labels. A missing value displays an em dash, and `onClick` makes the label open its modal.
 * @param props.emptyMessage - Replaces the labels and values when nothing is selected.
 * @param props.navigation - Arrows for browsing earlier and later values. Leave out a callback to turn its arrow off.
 * @param props.actions - Buttons with unique labels that each open a modal. Pass `false` for one the user can't use, and disable one whose data isn't ready.
 * @param props.loading - Replaces the values with the loading spinner.
 * @param props.loadingLabel - What is loading, shown beside the spinner.
 * @param props.error - Failed load, shown with its reason and Retry while `cause` is set. Values already loaded stay visible.
 * @example <Dashboard title="Notes" details={[{ label: 'Notes', value: notes?.length }]} loading={query.isLoading} error={{ message: 'Notes unavailable', cause: query.error, retry: query.refetch }} actions={[{ label: 'View', ariaLabel: 'View notes', disabled: !notes?.length, onClick: openNotes }]} />
 */
export default function Dashboard({
  title,
  details,
  emptyMessage,
  navigation,
  actions = [],
  loading = false,
  loadingLabel,
  error,
}: DashboardProps) {
  // Messages
  const failed = !loading && Boolean(error?.cause);
  const messages: MessageValue[] = [
    failed && error && {
      message: error.message,
      details: getErrorMessage(error.cause),
      action: { label: 'Retry', onClick: error.retry },
    },
  ];

  // Actions
  const allowedActions = actions.filter(action => action !== false);

  // Content
  let content = details && (
    <dl className="details">
      {details.map(({ label, value, tone, onClick }) => (
        <div key={label}>
          <dt className={tone ? `text-${tone}` : 'text-muted'}>
            {onClick ? <button type="button" aria-haspopup="dialog" onClick={onClick}>{label}</button> : label}
          </dt>
          <dd className={tone && `text-${tone}`}>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
  if (emptyMessage) content = <p className="empty">{emptyMessage}</p>;
  if (loading) content = <LoadingSpinner inline label={loadingLabel} />;

  return (
    <article className="dashboard" aria-label={title} aria-busy={loading}>
      <MessageOverlay messages={messages} />
      <div className="content">{content}</div>
      {(navigation || allowedActions.length > 0) && <div className="actions">
        {navigation && <>
          <Button size="icon" variant="secondary" aria-label={`Previous ${navigation.label}`}
            disabled={!navigation.onPrevious} onClick={navigation.onPrevious}>
            <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
          </Button>
          <Button size="icon" variant="secondary" aria-label={`Next ${navigation.label}`}
            disabled={!navigation.onNext} onClick={navigation.onNext}>
            <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
          </Button>
        </>}
        {allowedActions.map(({ label, ariaLabel, disabled, onClick }) => <Button
          key={label} size="sm" variant="secondary" aria-label={ariaLabel} aria-haspopup="dialog" disabled={disabled} onClick={onClick}
        >{label}</Button>)}
      </div>}
    </article>
  );
}
