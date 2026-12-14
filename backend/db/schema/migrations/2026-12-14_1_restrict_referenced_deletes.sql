-- Keep records that other records still reference. Services report these rejections as conflicts instead of
-- checking for references before deleting.
ALTER TABLE public.lead_notes
  DROP CONSTRAINT lead_notes_lead_id_fkey,
  ADD CONSTRAINT lead_notes_lead_id_fkey
    FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE RESTRICT;

ALTER TABLE public.youth_profile_notes
  DROP CONSTRAINT youth_profile_notes_youth_id_fkey,
  ADD CONSTRAINT youth_profile_notes_youth_id_fkey
    FOREIGN KEY (youth_id) REFERENCES public.youth_profiles(user_id) ON DELETE RESTRICT;

ALTER TABLE public.youth_profiles
  DROP CONSTRAINT fk_youth_profiles_school,
  ADD CONSTRAINT fk_youth_profiles_school
    FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE RESTRICT;

ALTER TABLE public.program_sessions
  DROP CONSTRAINT fk_program_sessions_assignment,
  ADD CONSTRAINT fk_program_sessions_assignment
    FOREIGN KEY (program_id, cycle_id) REFERENCES public.program_cycle_assignments(program_id, cycle_id) ON DELETE RESTRICT;

-- Program titles are unique regardless of case.
ALTER TABLE public.programs DROP CONSTRAINT programs_title_key;
CREATE UNIQUE INDEX programs_title_key ON public.programs (lower(title));
