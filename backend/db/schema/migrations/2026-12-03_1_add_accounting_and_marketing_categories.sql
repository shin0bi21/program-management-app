-- Add Accounting and Marketing to the categories shared by Hours and Tasks.
ALTER TABLE time_entries
  DROP CONSTRAINT time_entries_category_check,
  ADD CONSTRAINT time_entries_category_check CHECK (category IN (
    'program_delivery', 'planning_prep', 'meeting', 'administration',
    'accounting', 'marketing', 'outreach', 'maintenance', 'other'
  ));

ALTER TABLE tasks
  DROP CONSTRAINT tasks_category_check,
  ADD CONSTRAINT tasks_category_check CHECK (category IN (
    'program_delivery', 'planning_prep', 'meeting', 'administration',
    'accounting', 'marketing', 'outreach', 'maintenance', 'other'
  ));
