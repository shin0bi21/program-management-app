import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { renderWithQueryClient as render } from '../../../tests/queryClientTestUtils';
import PublicHomepage from './PublicHomepage';
import { getPublicHomepageImages, getPublicHomepagePrograms, getPublicHomepageTeam } from './api/publicHomepage.api';
import type { HomepageImageList } from '../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';
import type { HomepageTeamList } from '../../../../../backend/src/features/homepage/common/contracts/public.schemas';

const mockUseSectionRouting = vi.hoisted(() => vi.fn());

vi.mock('../../../auth/session', () => ({
  useAuth: () => ({ isAuthenticated: false }),
}));

vi.mock('./api/publicHomepage.api', () => ({
  getPublicHomepageImages: vi.fn(),
  getPublicHomepagePrograms: vi.fn(),
  getPublicHomepageTeam: vi.fn(),
  submitPublicLead: vi.fn(),
}));

vi.mock('./hooks/useSectionRouting', () => ({
  useSectionRouting: mockUseSectionRouting,
}));

const images: HomepageImageList['images'] = [{
  id: 'image-1',
  imageUrl: '/adventure_bay.png',
  mobileUrl: '/adventure_bay-mobile.webp',
  thumbnailUrl: '/adventure_bay.png',
  altText: 'Youth trip',
  caption: 'Youth trip.',
  displayOrder: 0,
  createdAt: '2026-07-27T12:00:00.000Z',
}];

describe('PublicHomepage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getPublicHomepageImages).mockResolvedValue({ images });
    vi.mocked(getPublicHomepagePrograms).mockResolvedValue({ programs: [] });
    vi.mocked(getPublicHomepageTeam).mockResolvedValue({ members: [] });
  });

  // Entry and readiness.
  it('defers direct section routing until managed content has loaded', async () => {
    let finishImages!: (content: HomepageImageList) => void;
    vi.mocked(getPublicHomepageImages).mockReturnValue(new Promise(resolve => { finishImages = resolve; }));
    renderHomepage('/sign-up');

    // Only the photos are still loading once a single status remains.
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Loading photos…'));
    expect(mockUseSectionRouting).toHaveBeenLastCalledWith({ disabled: true });

    finishImages({ images });

    expect(await screen.findByAltText('Youth trip')).toBeInTheDocument();
    expect(mockUseSectionRouting).toHaveBeenLastCalledWith({ disabled: false });
  });

  it('defers section routing until the team section has loaded', async () => {
    let finishTeam!: (content: HomepageTeamList) => void;
    vi.mocked(getPublicHomepageTeam).mockReturnValue(new Promise(resolve => { finishTeam = resolve; }));
    renderHomepage('/team');

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Loading team…'));
    expect(mockUseSectionRouting).toHaveBeenLastCalledWith({ disabled: true });

    finishTeam({ members: [] });

    await waitFor(() => expect(mockUseSectionRouting).toHaveBeenLastCalledWith({ disabled: false }));
  });

  // Rendered states.
  it('renders hero images independently while programming loads', async () => {
    vi.mocked(getPublicHomepagePrograms).mockReturnValue(new Promise(() => {}));
    renderHomepage();

    expect(await screen.findByAltText('Youth trip')).toBeInTheDocument();
    expect(screen.getByText('Loading programs…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Interested?' })).toBeInTheDocument();
  });

  it('keeps signup available when photos fail and loads them on retry', async () => {
    vi.mocked(getPublicHomepageImages).mockRejectedValueOnce(new Error('Photos unavailable'));
    renderHomepage();

    expect(await screen.findByText('Photos couldn’t load.')).toBeInTheDocument();
    const navigation = screen.getByRole('navigation', { name: 'Page sections' });
    expect(within(navigation).getByRole('link', { name: 'Sign Up' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Interested?' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByAltText('Youth trip')).toBeInTheDocument();
  });
});

/**
 * Renders the public homepage at one of its section paths.
 * @param path - Public path being visited.
 * @example renderHomepage('/team') // opens the homepage at its team section
 */
function renderHomepage(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><PublicHomepage /></MemoryRouter>);
}
