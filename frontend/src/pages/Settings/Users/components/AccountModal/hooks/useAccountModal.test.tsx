import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { User } from '../../../types';
import useAccountModal from './useAccountModal';

const account: User = {
  id: 'account-1',
  firstName: 'Sam',
  lastName: 'Staff',
  email: 'sam@example.com',
  role: 'staff',
  status: 'active',
  createdAt: '2026-08-01T00:00:00.000Z',
  programIds: ['00000000-0000-4000-8000-000000000001'],
};

/**
 * Renders the hook's validated account command boundary with editable domain fields.
 * @param props - Optional saved staff account and save handler.
 * @example <AccountFormHarness account={account} onSave={save} />
 */
function AccountFormHarness({
  account: target,
  onSave,
}: Parameters<typeof useAccountModal>[0]) {
  const modal = useAccountModal({ account: target, onSave });

  return (
    <form aria-label="Account form" onSubmit={modal.submit}>
      <label>First name<input {...modal.register('firstName')} /></label>
      <label>Last name<input {...modal.register('lastName')} /></label>
      <label>Email<input {...modal.register('email')} /></label>
      <label>Role<select {...modal.register('role')}>
        <option value="">Select a role</option>
        <option value="staff">Staff</option>
        <option value="project_manager">Project Manager</option>
        <option value="admin">Admin</option>
      </select></label>
      <button type="submit">Save</button>
      {modal.error && <p role="alert">{modal.error}</p>}
    </form>
  );
}

describe('useAccountModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes an invitation and delegates the validated payload to onSave', async () => {
    const onSave = vi.fn<Parameters<typeof useAccountModal>[0]['onSave']>().mockResolvedValue(undefined);
    render(<AccountFormHarness onSave={onSave} />);

    fireEvent.change(screen.getByLabelText('First name'), { target: { value: '  Sam  ' } });
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: '  Staff  ' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: '  sam@example.com  ' } });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'staff' } });
    await act(async () => {
      fireEvent.submit(screen.getByRole('form', { name: 'Account form' }));
    });

    expect(onSave).toHaveBeenCalledWith({
      firstName: 'Sam',
      lastName: 'Staff',
      email: 'sam@example.com',
      role: 'staff',
      programIds: [],
    });
  });

  it('preserves the project manager role when editing an account', async () => {
    const manager: User = { ...account, role: 'project_manager' };
    const onSave = vi.fn<Parameters<typeof useAccountModal>[0]['onSave']>().mockResolvedValue(undefined);
    render(<AccountFormHarness account={manager} onSave={onSave} />);

    await act(async () => {
      fireEvent.submit(screen.getByRole('form', { name: 'Account form' }));
    });

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      role: 'project_manager', programIds: manager.programIds,
    }));
  });

  it('initializes edit values and reports save failures without succeeding', async () => {
    const onSave = vi.fn<Parameters<typeof useAccountModal>[0]['onSave']>().mockRejectedValue(new Error('Email already exists'));
    render(<AccountFormHarness account={account} onSave={onSave} />);

    expect(screen.getByLabelText('First name')).toHaveValue('Sam');
    expect(screen.getByLabelText('Email')).toHaveValue('sam@example.com');
    await act(async () => {
      fireEvent.submit(screen.getByRole('form', { name: 'Account form' }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Email already exists');
    expect(onSave).toHaveBeenCalledWith({
      firstName: 'Sam',
      lastName: 'Staff',
      email: 'sam@example.com',
      role: 'staff',
      programIds: ['00000000-0000-4000-8000-000000000001'],
    });
  });
});
