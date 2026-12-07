import { useAuth } from '../../../../../auth/authContext';
import { getUser } from '../../../../../auth/storage';
import { useProgramReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';

/**
 * Supplies the signed-in account's display identity and its assigned programs.
 * Missing email or role displays as `—`; the program query exposes loading, error, and retry state.
 * @example const { name, role, programData } = useAccountData(); // 'Sofia Soft Skills', 'staff', assigned programs
 */
export default function useAccountData() {
  const user = getUser();
  const { role } = useAuth();
  const programData = useProgramReferences({ assignedOnly: true });

  return {
    name: [user?.firstName, user?.lastName].filter(Boolean).join(' '),
    email: user?.email ?? '—',
    role: role ?? '—',
    programData,
  };
}
