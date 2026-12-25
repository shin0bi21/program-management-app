import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeListQuery } from '../../../tests/factories/listQuery';
import { renderWithQueryClient } from '../../../tests/queryClientTestUtils';
import Users from './Users';

const mockUseAuth = vi.fn();
const mockUseUserTableData = vi.fn();
const preferenceApi = vi.hoisted(() => ({ getPreference: vi.fn(), setPreference: vi.fn() }));

vi.mock('../../../auth/authContext', () => ({ useAuth: () => mockUseAuth() }));
vi.mock('./components/UserTable/hooks/useUserTableData', () => ({
  default: (...args: unknown[]) => mockUseUserTableData(...args),
}));
vi.mock('../../../common/features/Preferences/account/api/preferences.api', () => preferenceApi);
vi.mock('./api/accounts.api', () => ({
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
  getSchoolReferences: vi.fn().mockResolvedValue([]),
}));
const accounts = [
  {
    id: 'admin-1',
    firstName: 'Alice',
    lastName: 'Admin',
    email: 'alice@example.com',
    role: 'admin',
    roleLabel: 'Admin',
    status: 'active',
    statusLabel: 'Active',
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'youth-1',
    firstName: 'Yara',
    lastName: 'Youth',
    email: 'yara@example.com',
    role: 'youth',
    roleLabel: 'Youth',
    status: 'invited',
    statusLabel: 'Invited',
    createdAt: '2026-02-01T00:00:00Z',
  },
] as const;

/**
 * Mounts the accounts route with an isolated query cache.
 * @returns The rendered route and its QueryClient for the current test.
 * @example renderPage() // renders Users under its query provider
 */
const renderPage = () => renderWithQueryClient(<Users />);

describe('Users', () => {
  beforeEach(() => {
    preferenceApi.getPreference.mockResolvedValue(null);
    preferenceApi.setPreference.mockImplementation((_key, value) => Promise.resolve(value));
    mockUseUserTableData.mockReset();
    mockUseUserTableData.mockReturnValue(makeListQuery([...accounts]));
  });

  // Entry and readiness.
  it('offers staff and youth invitations to administrators', async () => {
    mockUseAuth.mockReturnValue({ role: 'admin', permissions: ['read:accounts', 'write:accounts', 'write:youth_profiles'] });
    renderPage();
    await screen.findByRole('button', { name: 'Filters' });
    expect(screen.getByRole('button', { name: '+ Add' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.getByRole('menuitem', { name: 'Invite Staff' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Invite Youth' })).toBeInTheDocument();
  });

  it('forwards restored account filters to the table', async () => {
    mockUseAuth.mockReturnValue({ role: 'admin', permissions: ['read:accounts'] });
    preferenceApi.getPreference.mockResolvedValueOnce({ search: 'Jamie', filters: { statuses: ['invited'] } });
    renderPage();

    await waitFor(() => expect(mockUseUserTableData).toHaveBeenLastCalledWith(
      ['accounts', 'table'],
      expect.objectContaining({ statuses: ['invited'], search: 'Jamie' }),
      expect.any(Object),
      true,
    ));
  });

  it('shows the staff-scoped presentation without staff-management controls', async () => {
    mockUseAuth.mockReturnValue({ role: 'staff', permissions: ['read:accounts', 'write:accounts', 'write:youth_profiles'] });
    mockUseUserTableData.mockReturnValue(makeListQuery([accounts[1]]));

    renderPage();
    expect(screen.queryByRole('button', { name: '+ Add', expanded: false })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Add' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(await screen.findByRole('menuitem', { name: 'Status' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Role' })).not.toBeInTheDocument();
  });

  // Commands and dialogs.
  it('opens youth invitations for staff who can write youth profiles', async () => {
    mockUseAuth.mockReturnValue({ role: 'staff', permissions: ['read:accounts', 'write:youth_profiles'] });
    renderPage();
    await screen.findByRole('button', { name: 'Filters' });

    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));

    expect(screen.getByRole('dialog', { name: 'Invite Youth' })).toBeInTheDocument();
    expect(screen.getByLabelText('Login Email')).toBeInTheDocument();
  });

  it('opens the account status confirmation from the table action', async () => {
    mockUseAuth.mockReturnValue({ role: 'admin', permissions: ['read:accounts', 'write:accounts'] });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'More actions for Alice Admin' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Deactivate' }));

    expect(screen.getByRole('heading', { name: 'Deactivate Account' })).toBeInTheDocument();
    expect(screen.getByText('Deactivate login access for Alice Admin?')).toBeInTheDocument();
  });
});
