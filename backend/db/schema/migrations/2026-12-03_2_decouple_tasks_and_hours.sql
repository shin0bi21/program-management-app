-- Keep historical references and all recorded hours, including standalone delivery.
ALTER TABLE time_entries DROP CONSTRAINT time_entries_program_delivery_link_check;

ALTER TABLE tasks DROP CONSTRAINT tasks_state_check;
UPDATE tasks SET state = 'closed' WHERE state IN ('completed', 'cancelled');
ALTER TABLE tasks
  ADD CONSTRAINT tasks_state_check CHECK (state IN ('open', 'closed'));

-- Preserve saved status selections, combining the two former closed statuses.
UPDATE user_preferences AS preference
SET value = jsonb_set(preference.value, '{filters,statuses}', (
  SELECT jsonb_agg(status ORDER BY first_position)
  FROM (
    SELECT
      CASE status
        WHEN '"completed"'::jsonb THEN '"closed"'::jsonb
        WHEN '"cancelled"'::jsonb THEN '"closed"'::jsonb
        ELSE status
      END AS migrated_status,
      min(position) AS first_position
    FROM jsonb_array_elements(preference.value #> '{filters,statuses}') WITH ORDINALITY AS statuses(status, position)
    GROUP BY migrated_status
  ) AS selection(status, first_position)
)),
    updated_at = NOW()
WHERE preference.preference_key = 'task-preferences'
  AND jsonb_typeof(preference.value #> '{filters,statuses}') = 'array'
  AND (preference.value #> '{filters,statuses}') ?| ARRAY['completed', 'cancelled'];

ALTER TABLE time_entries
  DROP CONSTRAINT time_entries_category_check,
  DROP CONSTRAINT time_entries_program_delivery_source_check;

ALTER TABLE tasks DROP CONSTRAINT tasks_category_check;

UPDATE time_entries SET category = 'session' WHERE category = 'program_delivery';
UPDATE tasks SET category = 'session' WHERE category = 'program_delivery';

ALTER TABLE time_entries
  ADD CONSTRAINT time_entries_category_check CHECK (category IN (
    'session', 'planning_prep', 'meeting', 'administration',
    'accounting', 'marketing', 'outreach', 'maintenance', 'other'
  )),
  ADD CONSTRAINT time_entries_session_category_check CHECK (session_id IS NULL OR category = 'session');

ALTER TABLE tasks
  ADD CONSTRAINT tasks_category_check CHECK (category IN (
    'session', 'planning_prep', 'meeting', 'administration',
    'accounting', 'marketing', 'outreach', 'maintenance', 'other'
  ));

UPDATE user_preferences AS preference
SET value = jsonb_set(preference.value, '{filters,categories}', (
  SELECT jsonb_agg(
    CASE category WHEN '"program_delivery"'::jsonb THEN '"session"'::jsonb ELSE category END
    ORDER BY position
  )
  FROM jsonb_array_elements(preference.value #> '{filters,categories}') WITH ORDINALITY AS categories(category, position)
)),
    updated_at = NOW()
WHERE preference.preference_key IN ('hours-filters', 'task-preferences')
  AND preference.value #> '{filters,categories}' @> '["program_delivery"]'::jsonb;
