-- A task's open/closed value is its status everywhere the app names it.
ALTER TABLE tasks RENAME COLUMN state TO status;
ALTER TABLE tasks RENAME CONSTRAINT tasks_state_check TO tasks_status_check;
ALTER INDEX idx_tasks_category_state RENAME TO idx_tasks_category_status;
