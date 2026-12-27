import type { PreferenceKey } from '../../../../../../../backend/src/features/settings/preferences/common/contracts/preference.schemas';
import type { PageView } from '../../../../components/PageContainer/PageContainer';
import { preferenceOption } from '../../preferences.utils';
import useDevicePreferences from '../useDevicePreferences';

const PAGE_VIEWS: readonly PageView[] = ['calendar', 'table'];

/**
 * Owns a page's browser-local calendar/table view choice, delegating persistence to useDevicePreferences.
 * @param key - Page preference key.
 * @param defaultView - Starting view when no valid choice is saved.
 * @example useViewPreference('session-preferences', 'calendar')
 */
export default function useViewPreference(key: PreferenceKey, defaultView: PageView = 'calendar') {
  const { preferences, applyPreferences } = useDevicePreferences({
    scope: 'view',
    key,
    rules: {
      view: preferenceOption({ allowed: PAGE_VIEWS }, defaultView),
    },
  });

  return {
    view: preferences.view,
    setView: (view: PageView) => applyPreferences({ view }),
  };
}
