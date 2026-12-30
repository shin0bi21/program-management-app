import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import PublicHomepage from './PublicHomepage';

const homepageState = vi.hoisted(() => ({
  imagesLoading: false,
  imagesError: null as string | null,
  programsLoading: false,
  teamLoading: false,
}));
const mockUseSectionRouting = vi.hoisted(() => vi.fn());

vi.mock('../../../auth/session', () => ({
  useAuth: () => ({ isAuthenticated: false }),
}));

vi.mock('./hooks/useHomepageImages', () => ({
  useHomepageImages: () => ({
    images: [{
      id: 'image-1',
      imageUrl: '/adventure_bay.png',
      mobileUrl: '/adventure_bay-mobile.webp',
      thumbnailUrl: '/adventure_bay.png',
      altText: 'Youth trip',
      caption: 'Youth trip.',
      displayOrder: 0,
      createdAt: '2026-07-27T12:00:00.000Z',
    }],
    loading: homepageState.imagesLoading,
    error: homepageState.imagesError,
    refresh: vi.fn(),
  }),
}));

vi.mock('./hooks/useHomepagePrograms', () => ({
  useHomepagePrograms: () => ({
    programs: [],
    loading: homepageState.programsLoading,
    error: null,
    refresh: vi.fn(),
  }),
}));

vi.mock('./hooks/useHomepageTeam', () => ({
  useHomepageTeam: () => ({
    members: [],
    loading: homepageState.teamLoading,
    error: null,
    refresh: vi.fn(),
  }),
}));

vi.mock('./hooks/useSectionRouting', () => ({
  useSectionRouting: mockUseSectionRouting,
}));

describe('PublicHomepage', () => {
  beforeEach(() => {
    homepageState.imagesLoading = false;
    homepageState.imagesError = null;
    homepageState.programsLoading = false;
    homepageState.teamLoading = false;
    mockUseSectionRouting.mockClear();
  });

  // Entry and readiness.
  it('defers direct section routing until managed content has loaded', () => {
    homepageState.imagesLoading = true;
    const view = render(
      <MemoryRouter initialEntries={['/sign-up']}>
        <PublicHomepage />
      </MemoryRouter>,
    );

    expect(mockUseSectionRouting).toHaveBeenLastCalledWith({ disabled: true });
    expect(screen.getByRole('status')).toHaveTextContent('Loading photos…');

    homepageState.imagesLoading = false;
    view.rerender(
      <MemoryRouter initialEntries={['/sign-up']}>
        <PublicHomepage />
      </MemoryRouter>,
    );

    expect(mockUseSectionRouting).toHaveBeenLastCalledWith({ disabled: false });
    expect(screen.getByAltText('Youth trip')).toBeInTheDocument();
  });

  it('defers section routing until the team section has loaded', () => {
    homepageState.teamLoading = true;
    render(<MemoryRouter initialEntries={['/team']}><PublicHomepage /></MemoryRouter>);

    expect(mockUseSectionRouting).toHaveBeenLastCalledWith({ disabled: true });
    expect(screen.getByRole('status')).toHaveTextContent('Loading team…');
  });

  // Rendered states.
  it('renders hero images independently while programming loads', () => {
    homepageState.programsLoading = true;
    render(
      <MemoryRouter>
        <PublicHomepage />
      </MemoryRouter>,
    );

    expect(screen.getByAltText('Youth trip')).toBeInTheDocument();
    expect(screen.getByText('Loading programs…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Interested?' })).toBeInTheDocument();
  });

  it('keeps signup available when photos fail', () => {
    homepageState.imagesError = 'Photos unavailable';
    render(<MemoryRouter><PublicHomepage /></MemoryRouter>);

    const navigation = screen.getByRole('navigation', { name: 'Page sections' });
    expect(within(navigation).getByRole('link', { name: 'Sign Up' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Interested?' })).toBeInTheDocument();
  });
});
