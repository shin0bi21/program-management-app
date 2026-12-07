import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HeroSection from './HeroSection';
import type { HeroPhoto, HeroSectionProps } from './heroSectionSchema';

const photos: HeroPhoto[] = [
  {
    src: '/programming/photo-1.png',
    mobileSrc: '/programming/photo-1-mobile.webp',
    alt: 'First hero photo',
    caption: 'First caption.',
  },
  {
    src: '/programming/photo-2.png',
    alt: 'Second hero photo',
    caption: 'Second caption.',
  },
];

describe('HeroSection', () => {
  it('navigates client-side to programming and signup from the hero CTAs', () => {
    renderHeroSection({ photos });

    const exploreLink = screen.getByRole('link', { name: /explore programs/i });
    const signupLink = screen.getByRole('link', { name: /sign up/i });
    expect(exploreLink).toHaveAttribute('href', '/programming');
    expect(signupLink).toHaveAttribute('href', '/sign-up');

    fireEvent.click(exploreLink);
    expect(screen.getByTestId('router-path')).toHaveTextContent('/programming');

    fireEvent.click(signupLink);
    expect(screen.getByTestId('router-path')).toHaveTextContent('/sign-up');
  });

  it('shows loading while photos load', () => {
    renderHeroSection({ photos: [], loading: true });

    expect(screen.getByRole('status')).toHaveTextContent('Loading photos…');
  });

  it('shows a retry action when photos fail to load', () => {
    const onRetry = vi.fn<NonNullable<HeroSectionProps['onRetry']>>();
    renderHeroSection({ photos: [], error: 'Network error', onRetry });

    expect(screen.getByRole('alert')).toHaveTextContent('Photos couldn’t load.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('moves between photos with the navigation buttons', () => {
    renderHeroSection({ photos });

    fireEvent.click(screen.getByRole('button', { name: /show next photo/i }));
    expect(screen.getByAltText('Second hero photo')).toBeInTheDocument();
    expect(screen.getByText('Second caption.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /show previous photo/i }));
    expect(screen.getByAltText('First hero photo')).toBeInTheDocument();
    expect(screen.getByText('First caption.')).toBeInTheDocument();
  });
});

function renderHeroSection(props: HeroSectionProps) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <LocationProbe />
      <HeroSection {...props} />
    </MemoryRouter>,
  );
}

function LocationProbe() {
  const { pathname } = useLocation();
  return <span data-testid="router-path">{pathname}</span>;
}
