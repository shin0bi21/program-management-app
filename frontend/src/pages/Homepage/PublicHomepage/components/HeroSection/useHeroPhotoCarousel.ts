import { useEffect, useState } from 'react';
import type { HomepageImage } from '../../../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';

const HERO_PHOTO_INTERVAL_MS = 10000;

interface UseHeroPhotoCarouselOptions {
  photos: HomepageImage[];
}

/**
 * Selects the visible hero photo, advances it every 10 seconds, and preloads its neighbours.
 * Manual navigation restarts the 10-second countdown; a new photo list starts again at the first photo.
 * @param options.photos - Saved homepage images in display order.
 * @example useHeroPhotoCarousel({ photos }) // activePhoto is photos[0] until the timer or controls move it
 */
export function useHeroPhotoCarousel({ photos }: UseHeroPhotoCarouselOptions) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const activePhoto = photos[photoIndex] ?? photos[0] ?? null;
  const hasMultiplePhotos = photos.length > 1;

  useEffect(() => {
    setPhotoIndex(0);
  }, [photos]);

  useEffect(() => {
    if (!hasMultiplePhotos) return;

    const mobileViewport = typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 820px)').matches
      : window.innerWidth <= 820;
    const adjacentIndexes = new Set([
      (photoIndex + 1) % photos.length,
      (photoIndex - 1 + photos.length) % photos.length,
    ]);

    adjacentIndexes.forEach((index) => {
      const photo = photos[index];
      const preloader = new window.Image();
      preloader.src = mobileViewport && photo.mobileUrl ? photo.mobileUrl : photo.imageUrl;
    });
  }, [hasMultiplePhotos, photoIndex, photos]);

  // Restart the countdown whenever the photo changes, including manual navigation.
  useEffect(() => {
    if (!hasMultiplePhotos) return;

    const timeoutId = window.setTimeout(() => {
      setPhotoIndex((current) => (current + 1) % photos.length);
    }, HERO_PHOTO_INTERVAL_MS);

    return () => window.clearTimeout(timeoutId);
  }, [hasMultiplePhotos, photoIndex, photos.length]);

  const goToPreviousPhoto = () => {
    if (!photos.length) return;
    setPhotoIndex((current) => (current - 1 + photos.length) % photos.length);
  };

  const goToNextPhoto = () => {
    if (!photos.length) return;
    setPhotoIndex((current) => (current + 1) % photos.length);
  };

  return {
    activePhoto,
    hasMultiplePhotos,
    goToPreviousPhoto,
    goToNextPhoto,
  };
}
