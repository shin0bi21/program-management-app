import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeAccount } from '../../../../../tests/factories/account';
import useAccountSelection from './useAccountSelection';

const account = makeAccount();

describe('useAccountSelection', () => {
  it('keeps the clicked account and updates or removes only the selected account', () => {
    const { result } = renderHook(() => useAccountSelection());

    act(() => result.current.selectAccount(account));
    expect(result.current.selectedAccount).toEqual(account);
    expect(result.current.selectedAccountId).toBe(account.id);

    act(() => result.current.updateSelectedAccount({ ...account, id: 'another-account' }));
    expect(result.current.selectedAccount).toEqual(account);

    const savedAccount = { ...account, firstName: 'Updated' };
    act(() => result.current.updateSelectedAccount(savedAccount));
    expect(result.current.selectedAccount).toEqual(savedAccount);

    act(() => result.current.removeSelectedAccount('another-account'));
    expect(result.current.selectedAccountId).toBe(account.id);
    act(() => result.current.removeSelectedAccount(account.id));
    expect(result.current.selectedAccount).toBeNull();
    expect(result.current.selectedAccountId).toBeNull();
  });
});
