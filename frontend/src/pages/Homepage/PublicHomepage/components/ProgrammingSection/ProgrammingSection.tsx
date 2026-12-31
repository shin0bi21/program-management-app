import Button from '../../../../../common/components/Button/Button';
import LoadingSpinner from '../../../../../common/components/LoadingSpinner/LoadingSpinner';
import ProgramCard from './ProgramCard/ProgramCard';
import type { HomepageProgram } from '../../../../../../../backend/src/features/homepage/common/contracts/public.schemas';
import './ProgrammingSection.css';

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
}: ProgrammingSectionProps) {
  return (
    <section id="programming" className="programming-section" aria-labelledby="programming-title">
      <div className="section-inner">
        <div className="section-heading">
          <h2 id="programming-title" className="section-title">
            Programming
          </h2>
        </div>
        {error && (
          <div className="section-request-error" role="alert">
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
}: Required<Omit<ProgrammingSectionProps, 'onRetry'>>) {
  if (loading) return <LoadingSpinner label="Loading programs…" />;
  if (programs.length) return programs.map((program) => <ProgramCard key={program.id} program={program} />);
  if (error) return null;

  return <p className="section-status">No programs available.</p>;
}
