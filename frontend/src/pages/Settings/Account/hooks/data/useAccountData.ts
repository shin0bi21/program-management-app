import { useAuth } from '../../../../../auth/session';
import { useProgramReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';

/**
 * Supplies the signed-in account's display identity and its assigned programs.
 * Missing email or role displays as `—`; the program query exposes loading, error, and retry state.
 * @example const { name, role, programData } = useAccountData(); // 'Sofia Soft Skills', 'staff', assigned programs
 */
export default function useAccountData() {
  const { user, role } = useAuth();
  const programData = useProgramReferences({ scope: 'assigned', includeInternal: true });

  return {
    name: [user?.firstName, user?.lastName].filter(Boolean).join(' '),
    email: user?.email ?? '—',
    role: role ?? '—',
    programData,
  };
}
