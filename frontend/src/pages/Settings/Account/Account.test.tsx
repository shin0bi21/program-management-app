import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getProgramReferences } from '../../../common/features/referenceData/api/referenceData.api';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import Account from './Account';
import { deleteAccountPhoto, getAccountPhoto, uploadAccountPhoto } from './api/accountPhoto.api';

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

vi.mock('../../../common/features/referenceData/api/referenceData.api', () => ({
  getProgramReferences: vi.fn(),
}));

vi.mock('./api/accountPhoto.api', () => ({
  getAccountPhoto: vi.fn(),
  uploadAccountPhoto: vi.fn(),
  deleteAccountPhoto: vi.fn(),
}));

vi.mock('../../../auth/session', () => ({ useAuth: () => currentAuth }));

const baseAuth = {
  user: {
    id: 'user-1',
    firstName: 'Sofia',
    lastName: 'Soft Skills',
    email: 'softskills.staff@local.test',
  },
  role: 'staff',
  permissions: [] as string[],
};
let currentAuth = baseAuth;

describe('My Account', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(getAccountPhoto).mockResolvedValue({ photoUrl: null });
    vi.mocked(uploadAccountPhoto).mockResolvedValue({ photoUrl: null });
    vi.mocked(deleteAccountPhoto).mockResolvedValue(undefined);
    vi.mocked(getProgramReferences).mockResolvedValue([
      { id: 'soft-skills', title: 'Soft Skills' },
      { id: 'drop-in', title: 'Drop In' },
    ]);
  });

  it('displays formatted identity and assigned programs for the signed-in user', async () => {
    renderAccount();

    expect(screen.getByText('Sofia Soft Skills')).toBeInTheDocument();
    expect(screen.getByText('softskills.staff@local.test')).toBeInTheDocument();
    expect(await screen.findByText('Soft Skills, Drop In')).toBeInTheDocument();
    expect(getProgramReferences).toHaveBeenCalledWith({ scope: 'assigned', includeInternal: true }, { signal: expect.any(AbortSignal) });
  });

  it.each([
    ['project_manager', 'Project Manager'],
    ['admin', 'Admin'],
  ] as const)('labels the %s role as the Users table does', async (role, label) => {
    renderAccount({ ...baseAuth, role });

    expect(await screen.findByText(label)).toBeInTheDocument();
  });

  it('reports program failures through the page overlay and retries them', async () => {
    vi.mocked(getProgramReferences)
      .mockRejectedValueOnce(new Error('Could not load assigned programs.'))
      .mockResolvedValueOnce([{ id: 'soft-skills', title: 'Soft Skills' }]);

    renderAccount();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load assigned programs.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Soft Skills')).toBeInTheDocument();
    expect(getProgramReferences).toHaveBeenCalledTimes(2);
  });

  it('displays and removes an existing profile photo', async () => {
    vi.mocked(getAccountPhoto).mockResolvedValue({ photoUrl: '/public/users/user-1/photo/display?v=file-1' });

    renderAccount();
    expect(await screen.findByRole('img', { name: 'Sofia Soft Skills profile photo' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(deleteAccountPhoto).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: 'Upload Photo' })).toBeInTheDocument();
  });
});

/** Mounts Account with real useAccountData and an isolated query cache. @example renderAccount() */
function renderAccount(auth: typeof baseAuth = baseAuth) {
  currentAuth = auth;
  return renderWithQueryClient(<Account />);
}
