import { useId, type ReactElement } from 'react';
import { useBioClamp } from './hooks/useBioClamp';

interface ResourceCardProps {
  name: string;
  role: string;
  bio: string;
  badge?: string;
  education?: string;
  school?: string;
  imageSrc?: string;
  imageMobileSrc?: string;
  imageAlt?: string;
}

/**
 * Displays one staff profile card with an optional photo, falling back to the name's first letter.
 * Long bios are clamped to a few lines with a Read more toggle.
 * @param props.imageMobileSrc - Narrow-screen photo used at 820px and below when provided.
 * @param props.education - Credential shown before the school, separated by a comma when both exist.
 * @example <ResourceCard name="Quinton" role="Co-Founder" bio="…" imageSrc="/team/quinton.webp" />
 */
export default function ResourceCard({
  name,
  role,
  bio,
  badge,
  education,
  school,
  imageSrc,
  imageMobileSrc,
  imageAlt,
}: ResourceCardProps): ReactElement {
  const initial = name.charAt(0).toUpperCase();
  const bioId = useId();
  const { bioRef, expanded, overflowing, toggle } = useBioClamp();

  return (
    <article className="resource-card" role="listitem">
      <header className="resource-header">
        <div className="resource-photo-panel">
          {imageSrc ? (
            <picture>
              {imageMobileSrc && <source media="(max-width: 820px)" srcSet={imageMobileSrc} />}
              <img
                className="resource-photo"
                src={imageSrc}
                alt={imageAlt ?? ''}
                loading="lazy"
                decoding="async"
              />
            </picture>
          ) : (
            <div
              className="resource-photo resource-photo-placeholder"
              aria-hidden="true"
            >
              <span>{initial}</span>
            </div>
          )}
        </div>
        <div className="resource-heading">
          <h3 className="resource-name">{name}</h3>
          <p className="resource-role">{role}</p>
          {badge && <p className="resource-badge">{badge}</p>}
        </div>
      </header>

      <div className="resource-content">
        {(education || school) && (
          <p className="resource-education">
            {education}{education && school && ', '}{school}
          </p>
        )}
        <p
          ref={bioRef}
          id={bioId}
          className={`resource-bio${expanded ? '' : ' resource-bio--clamped'}`}
        >
          {bio}
        </p>
        {(overflowing || expanded) && (
          <button
            type="button"
            className="resource-bio-toggle"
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
