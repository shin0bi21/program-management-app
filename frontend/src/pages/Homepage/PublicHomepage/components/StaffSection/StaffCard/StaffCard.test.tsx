import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HomepageTeamMember } from '../../../../../../../../backend/src/features/homepage/common/contracts/public.schemas';
import StaffCard from './StaffCard';

const member: HomepageTeamMember = {
  userId: 'user-1',
  name: 'Jamie Test',
  role: 'Facilitator',
  badge: null,
  education: null,
  school: null,
  bio: 'Supports local youth.',
  imageUrl: null,
  mobileUrl: null,
};

describe('StaffCard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('combines education and school in the staff details', () => {
    render(<StaffCard member={{ ...member, education: 'Social Work', school: 'University of Windsor' }} />);

    expect(screen.getByText('Social Work, University of Windsor')).toBeInTheDocument();
  });

  it('uses an initial placeholder when no image is supplied', () => {
    const { container } = render(<StaffCard member={member} />);

    expect(container.querySelector('.staff-photo-placeholder')).toHaveTextContent('J');
  });

  it('offers a Read more toggle for a clipped bio', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(80);
    render(<StaffCard member={member} />);

    const toggle = screen.getByRole('button', { name: 'Read more' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', screen.getByText('Supports local youth.').id);
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('hides the toggle when the bio fits', () => {
    render(<StaffCard member={member} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
