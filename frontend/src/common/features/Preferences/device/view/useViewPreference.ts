import type { PageView } from '../../../../components/PageContainer/PageContainer';
import type { PreferenceKey } from '../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import { preferenceOption } from '../../preferences';
import useDevicePreferences from '../useDevicePreferences';

const PAGE_VIEWS: readonly PageView[] = ['calendar', 'table'];

/**
 * Restores browser-local calendar/table view mode for one user's page.
 * @param key - Stable preference key for the page.
 * @param defaultView - Fallback view when storage is empty or invalid.
 * @example useViewPreference('hours-filters', 'calendar')
 */
export default function useViewPreference(key: PreferenceKey, defaultView: PageView = 'calendar') {
  const { preferences, applyPreferences } = useDevicePreferences({
    namespace: 'page-view',
    key,
    fields: {
      view: preferenceOption(PAGE_VIEWS, defaultView),
    },
  });

  return {
    view: preferences.view,
    setView: (view: PageView) => applyPreferences({ view }),
  };
}
