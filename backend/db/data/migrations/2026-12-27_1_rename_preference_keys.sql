-- Preference keys name the page whose records they hold: <page>-preferences.
-- The Programs page never saved preferences, so its key is retired.
DELETE FROM public.user_preferences
WHERE preference_key = 'program-filters';

UPDATE public.user_preferences
SET preference_key = CASE preference_key
  WHEN 'account-filters' THEN 'account-preferences'
  WHEN 'youth-profile-filters' THEN 'youth-preferences'
  WHEN 'session-filters' THEN 'session-preferences'
  WHEN 'hours-filters' THEN 'hours-preferences'
  WHEN 'outreach-external-leads-filters' THEN 'external-leads-preferences'
  WHEN 'outreach-internal-leads-filters' THEN 'internal-leads-preferences'
END
WHERE preference_key IN (
  'account-filters',
  'youth-profile-filters',
  'session-filters',
  'hours-filters',
  'outreach-external-leads-filters',
  'outreach-internal-leads-filters'
);
