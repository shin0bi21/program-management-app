import { useId } from 'react';
import { useBioClamp } from './hooks/useBioClamp';
import type { HomepageTeamMember } from '../../../../../../../../backend/src/features/homepage/common/contracts/public.schemas';
import './StaffCard.css';

interface StaffCardProps {
  member: HomepageTeamMember;
}

/**
 * Displays one staff profile card with an optional photo, falling back to the name's first letter.
 * Long bios are clamped to a few lines with a Read more toggle.
 * @param props.member - Public staff profile; its mobile photo is used at 820px and below when available.
 * @example <StaffCard member={member} />
 */
export default function StaffCard({ member }: StaffCardProps) {
  const { name, role, bio, badge, education, school, imageUrl, mobileUrl } = member;
  const initial = name.charAt(0).toUpperCase();
  const bioId = useId();
  const { bioRef, expanded, overflowing, toggle } = useBioClamp();

  return (
    <article className="staff-card" role="listitem">
      <header className="staff-header">
        <div className="staff-photo-panel">
          {imageUrl ? (
            <picture>
              {mobileUrl && <source media="(max-width: 820px)" srcSet={mobileUrl} />}
              <img
                className="staff-photo"
                src={imageUrl}
                alt=""
                loading="lazy"
                decoding="async"
              />
            </picture>
          ) : (
            <div
              className="staff-photo staff-photo-placeholder"
              aria-hidden="true"
            >
              <span>{initial}</span>
            </div>
          )}
        </div>
        <div className="staff-heading">
          <h3 className="staff-name">{name}</h3>
          <p className="staff-role">{role}</p>
          {badge && <p className="staff-badge">{badge}</p>}
        </div>
      </header>

      <div className="staff-content">
        {(education || school) && (
          <p className="staff-education">
            {education}{education && school && ', '}{school}
          </p>
        )}
        <p
          ref={bioRef}
          id={bioId}
          className={`staff-bio${expanded ? '' : ' clamped'}`}
        >
          {bio}
        </p>
        {(overflowing || expanded) && (
          <button
            type="button"
            className="staff-bio-toggle"
            aria-expanded={expanded}
            aria-controls={bioId}
            onClick={toggle}
          >
            {expanded ? 'Show less' : 'Read more'}
          </button>
        )}
      </div>
    </article>
  );
}
