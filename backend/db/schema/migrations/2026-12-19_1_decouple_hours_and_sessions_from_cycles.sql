DROP TRIGGER program_sessions_within_cycle_dates ON public.program_sessions;
DROP TRIGGER program_cycle_dates_contain_sessions ON public.program_cycles;
DROP FUNCTION public.enforce_session_within_cycle_dates();
DROP FUNCTION public.enforce_cycle_dates_contain_sessions();

ALTER TABLE public.program_sessions
  ADD CONSTRAINT program_sessions_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE RESTRICT,
  DROP COLUMN cycle_id;

ALTER TABLE public.time_entries DROP COLUMN cycle_id;

CREATE UNIQUE INDEX uq_program_sessions_program_title_start
  ON public.program_sessions (program_id, date, start_time, title);

CREATE FUNCTION public.session_has_roster_youth(target_session_id uuid, target_youth_id uuid)
RETURNS boolean
LANGUAGE sql STABLE
SET search_path TO public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM program_sessions session
    INNER JOIN programs program ON program.id = session.program_id
    WHERE session.id = target_session_id
      AND CASE WHEN program.enrollment_required THEN EXISTS (
        SELECT 1
        FROM program_enrollments enrollment
        WHERE enrollment.program_id = session.program_id
          AND enrollment.youth_id = target_youth_id
          AND enrollment.effective_period @> session.date
      ) ELSE EXISTS (
        SELECT 1
        FROM attendance_records attendance
        WHERE attendance.session_id = session.id
          AND attendance.youth_id = target_youth_id
          AND attendance.status = 'present'
      ) END
  );
$$;

CREATE OR REPLACE FUNCTION public.enforce_session_attachment_has_youth_in_roster()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO public, pg_temp
AS $$
BEGIN
  IF NOT public.session_has_roster_youth(
    (SELECT session_id FROM session_attachments WHERE id = NEW.attachment_id),
    NEW.youth_id
  ) THEN
    RAISE EXCEPTION 'Session attachments can only reference youth in the session roster' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_session_note_has_youth_in_roster()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO public, pg_temp
AS $$
BEGIN
  IF NOT public.session_has_roster_youth(
    (SELECT session_id FROM session_notes WHERE id = NEW.note_id),
    NEW.youth_id
  ) THEN
    RAISE EXCEPTION 'Session notes can only reference youth in the session roster' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
