import { useCallback, useState } from 'react';
import type { Account } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';

/**
 * Keeps the clicked account selected across table filters.
 * @example selection.selectAccount(row) // the row stays marked as selected
 */
export default function useAccountSelection() {
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);

  const selectAccount = useCallback((account: Account | null) => setSelectedAccount(account), []);
  const updateSelectedAccount = useCallback((account: Account) => {
    setSelectedAccount(current => current?.id === account.id ? account : current);
  }, []);
  const removeSelectedAccount = useCallback((accountId: Account['id']) => {
    setSelectedAccount(current => current?.id === accountId ? null : current);
  }, []);

  return {
    selectedAccount,
    selectedAccountId: selectedAccount?.id ?? null,
    selectAccount,
    updateSelectedAccount,
    removeSelectedAccount,
  };
}
