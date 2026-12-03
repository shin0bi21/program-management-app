import { useState, type ReactElement } from 'react';
import type { HeroPhoto as HeroPhotoData } from './heroSectionSchema';

type HeroPhotoProps = {
  photo: HeroPhotoData;
};

/**
 * Renders a hero photo inside a fixed-aspect frame with a blurred decorative backdrop
 * and mobile-to-desktop source fallback.
 * @param props.photo - Active carousel photo with desktop source, optional mobile variant, and alt text.
 * @example <HeroPhoto photo={activePhoto} />
 */
export default function HeroPhoto({ photo }: HeroPhotoProps): ReactElement {
  const [useMobileSource, setUseMobileSource] = useState(Boolean(photo.mobileSrc));
  const [unavailable, setUnavailable] = useState(false);

  if (unavailable) {
    return (
      <div className="hero-photo-unavailable" role="status">
        Photo unavailable
      </div>
    );
  }

  const mobileSource = useMobileSource && photo.mobileSrc
    ? <source media="(max-width: 820px)" srcSet={photo.mobileSrc} />
    : null;

  return (
    <>
      <picture className="hero-photo-backdrop-picture" aria-hidden="true">
        {mobileSource}
        <img
          src={photo.src}
          alt=""
          className="hero-photo-backdrop"
        />
      </picture>
      <picture className="hero-photo-picture">
        {mobileSource}
        <img
          src={photo.src}
          alt={photo.alt}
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
