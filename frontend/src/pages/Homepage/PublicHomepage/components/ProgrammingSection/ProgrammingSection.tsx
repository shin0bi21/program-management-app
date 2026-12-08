import type { ReactElement, ReactNode } from 'react';

import Button from '../../../../../common/components/Button/Button';
import ProgramCard from './ProgramCard/ProgramCard';
import type { HomepageProgram } from '../../types';

interface ProgrammingSectionProps {
  programs: HomepageProgram[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

/**
 * Lists public programs as cards with loading, empty, and retryable error states.
 * @param props.programs - Public program summaries in display order.
 * @param props.error - Shows an inline retry message above any programs already loaded.
 * @param props.onRetry - Retries the program request when provided.
 * @example <ProgrammingSection programs={programs} loading={false} error={null} onRetry={refresh} />
 */
export default function ProgrammingSection({
  programs,
  loading = false,
  error = null,
  onRetry,
}: ProgrammingSectionProps): ReactElement {
  return (
    <section id="programming" className="offerings-section" aria-labelledby="offerings-title">
      <div className="section-inner">
        <div className="section-heading">
          <h2 id="offerings-title" className="section-title">
            Programming
          </h2>
        </div>
        {error && (
          <div className="programming-request-error" role="alert">
            <span>Programming couldn’t load.</span>
            {onRetry && (
              <Button size="sm" variant="secondary" onClick={onRetry}>
                Retry
              </Button>
            )}
          </div>
        )}
        <div className="program-grid" aria-busy={loading}>
          {renderProgramGrid({ programs, loading, error })}
        </div>
      </div>
      <svg className="programming-wave" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path className="programming-wave__cream" d="M0 52C240 18 480 14 720 34s480 46 720 6v80H0Z" />
        <path className="programming-wave__orange" d="M0 74C260 40 500 40 740 62s460 40 700 2v56H0Z" />
        <path className="programming-wave__navy" d="M0 94C250 66 500 68 750 86s450 26 690-4v38H0Z" />
      </svg>
    </section>
  );
}

/**
 * Selects the program grid content for loading, loaded, empty, or failed requests.
 * A failed request with no programs renders nothing because the retry message already explains it.
 * @example renderProgramGrid({ programs: [], loading: false, error: null }) // 'No programs available.'
 */
function renderProgramGrid({
  programs,
  loading,
  error,
}: Required<Omit<ProgrammingSectionProps, 'onRetry'>>): ReactNode {
  if (loading) return <p className="program-empty" role="status">Loading programs…</p>;
  if (programs.length) return programs.map((program) => <ProgramCard key={program.id} program={program} />);
  if (error) return null;

  return <p className="program-empty">No programs available.</p>;
}
