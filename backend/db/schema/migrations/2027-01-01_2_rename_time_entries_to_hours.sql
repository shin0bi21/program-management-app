-- Everything else already calls these records hours.
ALTER TABLE public.time_entries RENAME TO hours;

ALTER TABLE public.hours RENAME CONSTRAINT time_entries_pkey TO hours_pkey;
ALTER TABLE public.hours RENAME CONSTRAINT time_entries_hours_check TO hours_hours_check;
ALTER TABLE public.hours RENAME CONSTRAINT time_entries_note_check TO hours_note_check;

ALTER TABLE public.hours RENAME CONSTRAINT time_entries_staff_id_fkey TO hours_staff_id_fkey;
ALTER TABLE public.hours RENAME CONSTRAINT time_entries_program_id_fkey TO hours_program_id_fkey;
ALTER TABLE public.hours RENAME CONSTRAINT fk_time_entries_program_category TO fk_hours_program_category;
ALTER TABLE public.hours RENAME CONSTRAINT fk_time_entries_created_by TO fk_hours_created_by;

-- Two of these still used the columns' earlier names, work_date and task.
ALTER TABLE public.hours RENAME CONSTRAINT time_entries_id_not_null TO hours_id_not_null;
ALTER TABLE public.hours RENAME CONSTRAINT time_entries_staff_id_not_null TO hours_staff_id_not_null;
ALTER TABLE public.hours RENAME CONSTRAINT time_entries_work_date_not_null TO hours_date_not_null;
ALTER TABLE public.hours RENAME CONSTRAINT time_entries_program_id_not_null TO hours_program_id_not_null;
ALTER TABLE public.hours RENAME CONSTRAINT time_entries_task_not_null TO hours_category_not_null;
ALTER TABLE public.hours RENAME CONSTRAINT time_entries_hours_not_null TO hours_hours_not_null;
ALTER TABLE public.hours RENAME CONSTRAINT time_entries_note_not_null TO hours_note_not_null;

ALTER INDEX public.idx_time_entries_staff_date RENAME TO idx_hours_staff_date;
ALTER INDEX public.idx_time_entries_program_date RENAME TO idx_hours_program_date;
ALTER INDEX public.idx_time_entries_category_date RENAME TO idx_hours_category_date;
