import { useCallback, useState } from 'react';
import type { YouthProfile } from '../../../../../../backend/src/features/youth/common/contracts/youth.schemas';

/**
 * Keeps the selected Youth profile across table changes.
 * @example useYouthSelection().selectProfile(profile)
 */
export function useYouthSelection() {
  const [selectedProfile, setSelectedProfile] = useState<YouthProfile | null>(null);
  const selectedProfileId = selectedProfile?.id ?? null;
  // Replace the selected profile with a saved copy; other saved profiles leave the selection unchanged.
  const updateSelectedProfile = useCallback((profile: YouthProfile) => {
    setSelectedProfile(current => current?.id === profile.id ? profile : current);
  }, []);

  return { selectedProfile, selectedProfileId, selectProfile: setSelectedProfile, updateSelectedProfile };
}
