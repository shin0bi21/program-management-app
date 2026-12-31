import Button from '../../../../../common/components/Button/Button';
import LoadingSpinner from '../../../../../common/components/LoadingSpinner/LoadingSpinner';
import StaffCard from './StaffCard/StaffCard';
import type { HomepageTeamMember } from '../../../../../../../backend/src/features/homepage/common/contracts/public.schemas';
import './StaffSection.css';

interface StaffSectionProps {
  members: HomepageTeamMember[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

/**
 * Lists public staff profiles as cards with loading and retryable error states.
 * The section is hidden once loading finishes with no staff to show.
 * @param props.members - Public staff profiles in display order.
 * @param props.error - Shows an inline retry message in place of the profiles.
 * @param props.onRetry - Retries the staff request when provided.
 * @example <StaffSection members={members} loading={false} error={null} onRetry={refresh} />
 */
export default function StaffSection({
  members,
  loading = false,
  error = null,
  onRetry,
}: StaffSectionProps) {
  if (!members.length && !loading && !error) return null;

  return (
    <section id="team" className="staff-section" aria-labelledby="staff-title">
      <div className="section-inner">
        <div className="section-heading">
          <h2 id="staff-title" className="section-title">Meet our team</h2>
        </div>
        {loading && <LoadingSpinner label="Loading team…" />}
        {error && (
          <div className="section-request-error" role="alert">
            <span>Our team couldn’t load.</span>
            {onRetry && (
              <Button size="sm" variant="secondary" onClick={onRetry}>
                Retry
              </Button>
            )}
          </div>
        )}
        {members.length > 0 && (
          <div className="staff-cards" role="list" aria-labelledby="staff-title">
            {members.map(member => <StaffCard key={member.userId} member={member} />)}
          </div>
        )}
      </div>
    </section>
  );
}
