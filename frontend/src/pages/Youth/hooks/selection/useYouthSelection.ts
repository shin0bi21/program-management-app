import { useCallback, useState } from 'react';
import type { YouthProfile } from '../../types';

export interface YouthSelection {
  selectedProfile: YouthProfile | null;
  selectedProfileId: YouthProfile['id'] | null;
  selectProfile: (profile: YouthProfile | null) => void;
  /** Replaces the selected profile with a saved copy; other saved profiles leave the selection unchanged. */
  updateSelectedProfile: (profile: YouthProfile) => void;
}

/**
 * Keeps the selected Youth profile across table changes.
 * @example useYouthSelection().selectProfile(profile)
 */
export function useYouthSelection(): YouthSelection {
  const [selectedProfile, setSelectedProfile] = useState<YouthProfile | null>(null);
  const selectedProfileId = selectedProfile?.id ?? null;
  const updateSelectedProfile = useCallback((profile: YouthProfile) => {
    setSelectedProfile(current => current?.id === profile.id ? profile : current);
  }, []);

  return { selectedProfile, selectedProfileId, selectProfile: setSelectedProfile, updateSelectedProfile };
}
