ALTER TABLE programs
  ADD COLUMN kind text NOT NULL DEFAULT 'youth',
  ALTER COLUMN enrollment_required DROP NOT NULL,
  ALTER COLUMN timezone DROP NOT NULL,
  ALTER COLUMN default_day_of_week DROP NOT NULL,
  ALTER COLUMN default_day_of_week DROP DEFAULT,
  ALTER COLUMN default_start_time DROP NOT NULL,
  ALTER COLUMN default_start_time DROP DEFAULT,
  ALTER COLUMN default_end_time DROP NOT NULL,
  ALTER COLUMN default_end_time DROP DEFAULT,
  ADD CONSTRAINT programs_kind_check CHECK (kind IN ('youth', 'internal')),
  ADD CONSTRAINT programs_kind_settings_check CHECK (
    (kind = 'youth' AND enrollment_required IS NOT NULL AND timezone IS NOT NULL)
    OR (kind = 'internal' AND enrollment_required IS NULL AND timezone IS NULL
      AND min_age IS NULL AND max_age IS NULL AND default_day_of_week IS NULL)
  ),
  ADD CONSTRAINT programs_schedule_defaults_check CHECK (
    num_nonnulls(default_day_of_week, default_start_time, default_end_time) IN (0, 3)
  );

WITH operations AS (
  INSERT INTO programs (title, kind, enrollment_required, timezone)
  VALUES ('Operations', 'internal', NULL, NULL)
  RETURNING id
)
INSERT INTO program_cycle_assignments (program_id, cycle_id)
SELECT operations.id, cycle.id
FROM operations
CROSS JOIN program_cycles cycle;

UPDATE tasks
SET program_id = (SELECT id FROM programs WHERE kind = 'internal' AND title = 'Operations')
WHERE program_id IS NULL;

UPDATE time_entries
SET program_id = (SELECT id FROM programs WHERE kind = 'internal' AND title = 'Operations')
WHERE program_id IS NULL;

ALTER TABLE tasks ALTER COLUMN program_id SET NOT NULL;
ALTER TABLE time_entries ALTER COLUMN program_id SET NOT NULL;

UPDATE user_preferences
SET value = jsonb_set(value, '{filters,programIds}', (value #> '{filters,programIds}') - 'general'),
    updated_at = NOW()
WHERE preference_key IN ('hours-filters', 'task-preferences')
  AND value #> '{filters,programIds}' @> '["general"]'::jsonb;
