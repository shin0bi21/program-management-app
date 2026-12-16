import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HeroSection from './HeroSection';
import type { HeroImage } from './types';

const photos: HeroImage[] = [
  {
    id: 'image-1',
    imageUrl: '/programming/photo-1.png',
    mobileUrl: '/programming/photo-1-mobile.webp',
    altText: 'First hero photo',
    caption: 'First caption.',
  },
  {
    id: 'image-2',
    imageUrl: '/programming/photo-2.png',
    mobileUrl: '/programming/photo-2-mobile.webp',
    altText: 'Second hero photo',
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
    const onRetry = vi.fn<NonNullable<ComponentProps<typeof HeroSection>['onRetry']>>();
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

/**
 * Renders the hero inside a router with a probe that shows the current path.
 * @param props - Photos and loading or error state for the scenario.
 * @example renderHeroSection({ photos }) // hero with both photos at '/'
 */
function renderHeroSection(props: ComponentProps<typeof HeroSection>) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <LocationProbe />
      <HeroSection {...props} />
    </MemoryRouter>,
  );
}

/**
 * Shows the router's current path so tests can observe client-side navigation.
 * @example <LocationProbe /> // <span data-testid="router-path">/</span>
 */
function LocationProbe() {
  const { pathname } = useLocation();
  return <span data-testid="router-path">{pathname}</span>;
}
