-- Existing Hours and Tasks must be reclassified before the category is retired.
ALTER TABLE time_entries
  DROP CONSTRAINT time_entries_category_check,
  ADD CONSTRAINT time_entries_category_check CHECK (category IN (
    'session', 'planning_prep', 'meeting', 'accounting',
    'marketing', 'outreach', 'maintenance', 'other'
  ));

ALTER TABLE tasks
  DROP CONSTRAINT tasks_category_check,
  ADD CONSTRAINT tasks_category_check CHECK (category IN (
    'session', 'planning_prep', 'meeting', 'accounting',
    'marketing', 'outreach', 'maintenance', 'other'
  ));

UPDATE user_preferences
SET value = jsonb_set(value, '{filters,categories}', (value #> '{filters,categories}') - 'administration'),
    updated_at = NOW()
WHERE preference_key IN ('hours-filters', 'task-preferences')
  AND value #> '{filters,categories}' @> '["administration"]'::jsonb;
