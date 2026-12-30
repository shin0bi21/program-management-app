import Button from '../../../../../common/components/Button/Button';
import ResourceCard from '../ResourceCard/ResourceCard';
import type { HomepageTeamMember } from '../../../../../../../backend/src/features/homepage/common/contracts/public.schemas';
import './TeamSection.css';

interface TeamSectionProps {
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
 * @example <TeamSection members={members} loading={false} error={null} onRetry={refresh} />
 */
export default function TeamSection({
  members,
  loading = false,
  error = null,
  onRetry,
}: TeamSectionProps) {
  if (!members.length && !loading && !error) return null;

  return (
    <section id="team" className="resources-section" aria-labelledby="resources-section-title">
      <div className="section-inner">
        <div className="section-heading split">
          <div className="section-heading-main">
            <h2 id="resources-section-title" className="section-title">Meet our team</h2>
          </div>
        </div>
        {loading && <p className="section-status" role="status">Loading team…</p>}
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
          <div className="resource-cards-grid" role="list" aria-labelledby="resources-section-title">
            {members.map(member => (
              <ResourceCard
                key={member.userId}
                name={member.name}
                role={member.role}
                bio={member.bio ?? ''}
                badge={member.badge ?? undefined}
                education={member.education ?? undefined}
                school={member.school ?? undefined}
                imageSrc={member.imageUrl ?? undefined}
                imageMobileSrc={member.mobileUrl ?? undefined}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
