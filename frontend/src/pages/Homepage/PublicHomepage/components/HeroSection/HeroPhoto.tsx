import { useState } from 'react';
import type { HomepageImage } from '../../../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';

interface HeroPhotoProps {
  photo: HomepageImage;
}

/**
 * Renders a hero photo inside a fixed-aspect frame with a blurred decorative backdrop
 * and mobile-to-desktop source fallback.
 * @param props.photo - Active carousel image; a blank mobile URL renders the desktop image at every width.
 * @example <HeroPhoto photo={activePhoto} />
 */
export default function HeroPhoto({ photo }: HeroPhotoProps) {
  const [useMobileSource, setUseMobileSource] = useState(Boolean(photo.mobileUrl));
  const [unavailable, setUnavailable] = useState(false);

  if (unavailable) {
    return (
      <div className="hero-photo-unavailable" role="status">
        Photo unavailable
      </div>
    );
  }

  const mobileSource = useMobileSource && photo.mobileUrl
    ? <source media="(max-width: 820px)" srcSet={photo.mobileUrl} />
    : null;

  return (
    <>
      <picture className="hero-photo-backdrop-picture" aria-hidden="true">
        {mobileSource}
        <img
          src={photo.imageUrl}
          alt=""
          className="hero-photo-backdrop"
        />
      </picture>
      <picture className="hero-photo-picture">
        {mobileSource}
        <img
          src={photo.imageUrl}
          alt={photo.altText}
          className="hero-photo-image"
          loading="eager"
          onError={() => {
            if (useMobileSource) {
              setUseMobileSource(false);
              return;
            }
            setUnavailable(true);
          }}
        />
      </picture>
    </>
  );
}
