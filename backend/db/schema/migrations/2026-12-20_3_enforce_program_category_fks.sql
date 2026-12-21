ALTER TABLE public.tasks
  DROP CONSTRAINT tasks_category_check,
  ADD CONSTRAINT fk_tasks_program_category
    FOREIGN KEY (program_id, category)
    REFERENCES public.program_has_categories(program_id, category_id)
    ON DELETE RESTRICT;

ALTER TABLE public.time_entries
  DROP CONSTRAINT time_entries_category_check,
  ADD CONSTRAINT fk_time_entries_program_category
    FOREIGN KEY (program_id, category)
    REFERENCES public.program_has_categories(program_id, category_id)
    ON DELETE RESTRICT;
