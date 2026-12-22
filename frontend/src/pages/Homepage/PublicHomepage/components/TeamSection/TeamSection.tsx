import { useEffect, useState } from 'react';
import { apiUrl } from '../../../../../http/transport';
import { getPublicHomepageTeam } from '../../api/publicHomepage.api';
import ResourceCard from '../ResourceCard/ResourceCard';
import './TeamSection.css';

type TeamCard = {
  userId: string;
  name: string;
  role: string;
  badge?: string;
  education?: string;
  school?: string;
  imageSrc: string;
  imageMobileSrc?: string;
  bio: string;
};

/**
 * Displays the staff profile cards loaded from `staff_profiles` and `users.photo_file_id`.
 * @example <TeamSection />
 */
export default function TeamSection() {
  const [team, setTeam] = useState<TeamCard[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    getPublicHomepageTeam({ signal: controller.signal })
      .then(({ members }) => {
        setTeam(members.map(member => ({
          userId: member.userId,
          name: member.name,
          role: member.role,
          badge: member.badge ?? undefined,
          education: member.education ?? undefined,
          school: member.school ?? undefined,
          imageSrc: member.imageUrl ? apiUrl(member.imageUrl) : '',
          imageMobileSrc: member.mobileUrl ? apiUrl(member.mobileUrl) : undefined,
          bio: member.bio ?? '',
        })));
      })
      .catch(() => {
        // Leave the team list empty if the public endpoint is temporarily unavailable.
      });
    return () => controller.abort();
  }, []);

  if (!team.length) return null;

  return (
    <section id="team" className="resources-section" aria-labelledby="resources-section-title">
      <div className="section-inner">
        <div className="section-heading split">
          <div className="section-heading-main">
            <h2 id="resources-section-title" className="section-title">Meet our team</h2>
          </div>
        </div>
        <div className="resource-cards-grid" role="list" aria-labelledby="resources-section-title">
          {team.map((resource) => (
            <ResourceCard key={resource.userId} {...resource} />
          ))}
        </div>
      </div>
    </section>
  );
}
