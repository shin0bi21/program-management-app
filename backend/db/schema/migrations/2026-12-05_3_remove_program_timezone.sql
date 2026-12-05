ALTER TABLE programs
  DROP CONSTRAINT programs_type_settings_check,
  ADD CONSTRAINT programs_type_settings_check CHECK (
    (type = 'youth' AND enrollment_required IS NOT NULL)
    OR (
      type = 'internal'
      AND enrollment_required IS NULL
      AND min_age IS NULL
      AND max_age IS NULL
      AND default_day_of_week IS NULL
    )
  );

ALTER TABLE programs DROP COLUMN timezone;

DROP TYPE program_timezone;
