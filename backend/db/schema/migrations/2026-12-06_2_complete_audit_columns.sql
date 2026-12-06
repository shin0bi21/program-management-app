-- Give every domain table the base_table audit columns, in base order, with user foreign keys that clear on user deletion.
-- System and log tables (tokens, auth codes, audit_log, auth_log, revoked tokens) are written by the system and stay as they are.

-- 1. attendance_records: marked_by becomes the creator and latest editor; updated_at already records marked_at.
ALTER TABLE public.attendance_records
  ADD COLUMN created_by uuid,
  ADD COLUMN updated_by uuid;
UPDATE public.attendance_records
SET created_by = marked_by, updated_by = marked_by, updated_at = GREATEST(updated_at, marked_at);
ALTER TABLE public.attendance_records
  DROP COLUMN marked_at,
  DROP COLUMN marked_by,
  ADD CONSTRAINT fk_attendance_records_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_attendance_records_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;

-- 2. user_preferences: each preference was saved by its owner.
ALTER TABLE public.user_preferences
  ADD COLUMN created_by uuid,
  ADD COLUMN updated_by uuid;
UPDATE public.user_preferences SET created_by = user_id, updated_by = user_id;
ALTER TABLE public.user_preferences
  ADD CONSTRAINT fk_user_preferences_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_user_preferences_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;

-- 3. user_program_assignments: move created_by after the new updated_at so audit columns keep base order.
ALTER TABLE public.user_program_assignments RENAME COLUMN created_by TO previous_created_by;
ALTER TABLE public.user_program_assignments
  ADD COLUMN updated_at timestamp with time zone DEFAULT now() NOT NULL,
  ADD COLUMN created_by uuid,
  ADD COLUMN updated_by uuid;
UPDATE public.user_program_assignments
SET updated_at = created_at, created_by = previous_created_by, updated_by = previous_created_by;
ALTER TABLE public.user_program_assignments
  DROP COLUMN previous_created_by,
  ADD CONSTRAINT fk_user_program_assignments_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_user_program_assignments_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;

-- 4. Youth links on attachments and notes: existing links have no recorded author.
ALTER TABLE public.session_attachment_has_youth
  ADD COLUMN updated_at timestamp with time zone DEFAULT now() NOT NULL,
  ADD COLUMN created_by uuid,
  ADD COLUMN updated_by uuid,
  ADD CONSTRAINT fk_session_attachment_has_youth_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_session_attachment_has_youth_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;
UPDATE public.session_attachment_has_youth SET updated_at = created_at;

ALTER TABLE public.session_note_has_youth
  ADD COLUMN updated_at timestamp with time zone DEFAULT now() NOT NULL,
  ADD COLUMN created_by uuid,
  ADD COLUMN updated_by uuid,
  ADD CONSTRAINT fk_session_note_has_youth_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_session_note_has_youth_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;
UPDATE public.session_note_has_youth SET updated_at = created_at;
