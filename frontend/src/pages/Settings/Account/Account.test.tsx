import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import Account from './Account';

const mockUseAccountData = vi.fn();
const mockGetAccountPhoto = vi.fn();
const mockUploadAccountPhoto = vi.fn();
const mockDeleteAccountPhoto = vi.fn();

vi.mock('../../Admin/Users/api/accounts.api', () => ({
  getAccountReferenceData: vi.fn().mockResolvedValue({
    roles: [
      { id: 'staff', name: 'Staff' },
      { id: 'project_manager', name: 'Project Manager' },
      { id: 'admin', name: 'Admin' },
      { id: 'youth', name: 'Youth' },
    ],
    statuses: [
      { id: 'invited', name: 'Invited' },
      { id: 'active', name: 'Active' },
      { id: 'inactive', name: 'Inactive' },
    ],
  }),
}));

vi.mock('./hooks/data/useAccountData', () => ({
  default: () => mockUseAccountData(),
}));

vi.mock('./api/accountPhoto.api', () => ({
  getAccountPhoto: () => mockGetAccountPhoto(),
  uploadAccountPhoto: (file: File) => mockUploadAccountPhoto(file),
  deleteAccountPhoto: () => mockDeleteAccountPhoto(),
}));

describe('My Account', () => {
  beforeEach(() => {
    mockGetAccountPhoto.mockReset();
    mockUploadAccountPhoto.mockReset();
    mockDeleteAccountPhoto.mockReset();
    mockGetAccountPhoto.mockResolvedValue({ photoUrl: null });
    mockUseAccountData.mockReturnValue({
      name: 'Sofia Soft Skills',
      email: 'softskills.staff@local.test',
      role: 'staff',
      programData: {
        data: [{ id: 'soft-skills', title: 'Soft Skills' }, { id: 'drop-in', title: 'Drop In' }],
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      },
    });
  });

  it.each([
    ['project_manager', 'Project Manager'],
    ['admin', 'Admin'],
  ])('labels the %s role as the Users table does', async (role, label) => {
    mockUseAccountData.mockReturnValue({
      ...mockUseAccountData(),
      role,
    });

    renderWithQueryClient(<Account />);

    expect(await screen.findByText(label)).toBeInTheDocument();
  });

  it('reports program failures through the page overlay and retries them', () => {
    const retryPrograms = vi.fn();
    mockUseAccountData.mockReturnValue({
      name: 'Sofia Soft Skills',
      email: 'softskills.staff@local.test',
      role: 'staff',
      programData: {
        data: undefined,
        isLoading: false,
        error: new Error('Could not load assigned programs.'),
        refetch: retryPrograms,
      },
    });

    renderWithQueryClient(<Account />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load assigned programs.');
    expect(retryPrograms).toHaveBeenCalledTimes(1);
  });

  it('displays and removes an existing profile photo', async () => {
    mockGetAccountPhoto.mockResolvedValue({ photoUrl: '/public/users/user-1/photo/display?v=file-1' });
    mockDeleteAccountPhoto.mockResolvedValue(undefined);

    renderWithQueryClient(<Account />);
    expect(await screen.findByRole('img', { name: 'Sofia Soft Skills profile photo' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(mockDeleteAccountPhoto).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: 'Upload Photo' })).toBeInTheDocument();
  });
});
