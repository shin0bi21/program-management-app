import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getProgramReferences } from '../../../../../common/features/referenceData/api/referenceData.api';
import { makeAccount } from '../../../../../tests/factories/account';
import { renderOpenModal } from '../../../../../tests/queryClientTestUtils';
import { getAccountReferenceData, setAccount } from '../../api/accounts.api';
import AccountModal, { type AccountModalProps } from './AccountModal';

vi.mock('../../api/accounts.api', () => ({ getAccountReferenceData: vi.fn(), setAccount: vi.fn() }));
vi.mock('../../../../../common/features/referenceData/api/referenceData.api', () => ({ getProgramReferences: vi.fn() }));

const account = makeAccount();

describe('AccountModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProgramReferences).mockResolvedValue([]);
    vi.mocked(getAccountReferenceData).mockResolvedValue({
      roles: [{ id: 'staff', name: 'Staff' }, { id: 'admin', name: 'Admin' }],
      statuses: [],
    });
  });

  it('sends a staff invitation and hands back the saved account', async () => {
    const saved = makeAccount({ role: 'staff', roleLabel: 'Staff', status: 'invited', statusLabel: 'Invited' });
    vi.mocked(setAccount).mockResolvedValue(saved);
    const onSaved = openAccountModal();

    fireEvent.change(screen.getByLabelText('First Name *'), { target: { value: 'Alice' } });
    fireEvent.change(screen.getByLabelText('Last Name *'), { target: { value: 'Admin' } });
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'alice@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setAccount).toHaveBeenCalledExactlyOnceWith({
      firstName: 'Alice', lastName: 'Admin', email: 'alice@example.com', role: 'staff', programIds: [],
    }, undefined);
  });

  it('saves an edited account and hands it back', async () => {
    const saved = makeAccount({ firstName: 'Alicia' });
    vi.mocked(setAccount).mockResolvedValue(saved);
    const onSaved = openAccountModal({ account });

    fireEvent.change(screen.getByLabelText('First Name *'), { target: { value: 'Alicia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(saved));
    expect(setAccount).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ firstName: 'Alicia' }), account.id);
  });

  it('keeps the form open and reports nothing when the save fails', async () => {
    vi.mocked(setAccount).mockRejectedValue(new Error('offline'));
    const onSaved = openAccountModal({ account });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

/** Opens the editor for a new or saved account, and returns its saved callback. */
function openAccountModal(overrides: Omit<AccountModalProps, 'onSaved'> = {}) {
  const onSaved = vi.fn<AccountModalProps['onSaved']>();
  renderOpenModal(AccountModal, { ...overrides, onSaved });
  return onSaved;
}
