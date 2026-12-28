import { Link } from 'react-router-dom';
import Button from '../../../../../common/components/Button/Button';
import LoadingSpinner from '../../../../../common/components/LoadingSpinner/LoadingSpinner';
import { useHeroPhotoCarousel } from './useHeroPhotoCarousel';
import HeroPhoto from './HeroPhoto';
import type { HomepageImage } from '../../../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';
import './HeroSection.css';

interface HeroSectionProps {
  photos: HomepageImage[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

/**
 * Renders the public homepage hero copy, section CTAs, and photo carousel.
 * @param props.photos - Saved homepage images in display order.
 * @param props.loading - Shows the loading placeholder while managed photos load.
 * @param props.error - Displays an inline retry state when the photo request fails.
 * @param props.onRetry - Retries the managed photo request when provided.
 * @example <HeroSection photos={photos} />
 */
export default function HeroSection({
  photos,
  loading = false,
  error = null,
  onRetry,
}: HeroSectionProps) {
  const { activePhoto, hasMultiplePhotos, goToPreviousPhoto, goToNextPhoto } = useHeroPhotoCarousel({ photos });
  const hasVisibleCaption = !loading && !error && Boolean(activePhoto);

  return (
    <section id="home" className="homepage-hero" aria-label="Organization branding">
      <div className="section-inner hero-inner">
        <h1 className="hero-title">
          Support that meets youth
          <br />
          <span className="hero-title-accent">where they are.</span>
        </h1>
        <p className="hero-description">
          Since 2022, Be Original has supported over 140 youth across Sandwich Towne and Windsor by providing a safe
          space, mentorship as well as programming focused on life skills and job readiness.
        </p>
        <div className="hero-actions" aria-label="Get involved">
          <Link className="hero-action primary" to="/programming">
            Explore Programs <span aria-hidden="true">→</span>
          </Link>
          <Link className="hero-action primary" to="/sign-up">
            Sign Up <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="hero-image-container">
          <div className="hero-photo-frame">
            {renderHeroPhotoStage({
              loading,
              error,
              onRetry,
              activePhoto,
              hasMultiplePhotos,
              goToPreviousPhoto,
              goToNextPhoto,
            })}
          </div>
          <p className="hero-photo-caption" aria-hidden={!hasVisibleCaption}>
            {hasVisibleCaption && activePhoto ? activePhoto.caption : '\u00a0'}
          </p>
        </div>
      </div>
    </section>
  );
}

interface HeroPhotoStageProps extends ReturnType<typeof useHeroPhotoCarousel> {
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
}

/**
 * Selects the hero frame content for loading, error, empty, or active photo states.
 * @example renderHeroPhotoStage({ loading: false, error: null, activePhoto, hasMultiplePhotos: true, goToPreviousPhoto, goToNextPhoto })
 */
function renderHeroPhotoStage({
  loading,
  error,
  onRetry,
  activePhoto,
  hasMultiplePhotos,
  goToPreviousPhoto,
  goToNextPhoto,
}: HeroPhotoStageProps) {
  if (loading) {
    return (
      <div className="hero-photo-state" role="status">
        <LoadingSpinner />
        Loading photos…
      </div>
    );
  }

  if (error) {
    return (
      <div className="hero-photo-state" role="alert">
        <span>Photos couldn’t load.</span>
        {onRetry && (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        )}
      </div>
    );
  }

  if (!activePhoto) {
    return <div className="hero-photo-state" role="status">No photos available.</div>;
  }

  return (
    <>
      <HeroPhoto key={activePhoto.id} photo={activePhoto} />
      {hasMultiplePhotos && (
        <div className="hero-photo-nav" aria-label="Photo navigation controls">
          <button
            type="button"
            className="hero-photo-nav-button"
            onClick={goToPreviousPhoto}
            aria-label="Show previous photo"
          >
            &lt;
          </button>
          <button
            type="button"
            className="hero-photo-nav-button"
            onClick={goToNextPhoto}
            aria-label="Show next photo"
          >
            &gt;
          </button>
        </div>
      )}
    </>
  );
}
