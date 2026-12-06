-- Give program_cycle_assignments its own uuid primary key so assignment audits file under the assignment's own ID.
-- Keep UNIQUE (program_id, cycle_id) and all dependent foreign keys pointing at (program_id, cycle_id).

CREATE TABLE public.program_cycle_assignments_new (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  program_id uuid NOT NULL,
  cycle_id uuid NOT NULL,
  LIKE public.base_table INCLUDING ALL
);

INSERT INTO public.program_cycle_assignments_new (
  program_id,
  cycle_id,
  created_by,
  updated_by,
  created_at,
  updated_at
)
SELECT
  program_id,
  cycle_id,
  created_by,
  updated_by,
  created_at,
  updated_at
FROM public.program_cycle_assignments;

ALTER TABLE public.program_enrollments DROP CONSTRAINT fk_program_enrollments_assignment;
ALTER TABLE public.program_sessions DROP CONSTRAINT fk_program_sessions_assignment;
ALTER TABLE public.time_entries DROP CONSTRAINT fk_time_entries_program_cycle;

DROP TABLE public.program_cycle_assignments;
ALTER TABLE public.program_cycle_assignments_new RENAME TO program_cycle_assignments;

ALTER TABLE ONLY public.program_cycle_assignments
  ADD CONSTRAINT program_cycle_assignments_pkey PRIMARY KEY (id),
  ADD CONSTRAINT program_cycle_assignments_program_id_cycle_id_key UNIQUE (program_id, cycle_id),
  ADD CONSTRAINT program_cycle_assignments_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE RESTRICT,
  ADD CONSTRAINT program_cycle_assignments_cycle_id_fkey FOREIGN KEY (cycle_id) REFERENCES public.program_cycles(id) ON DELETE RESTRICT,
  ADD CONSTRAINT program_cycle_assignments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT program_cycle_assignments_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_program_cycle_assignments_cycle ON public.program_cycle_assignments USING btree (cycle_id);

ALTER TABLE ONLY public.program_enrollments
  ADD CONSTRAINT fk_program_enrollments_assignment FOREIGN KEY (program_id, cycle_id) REFERENCES public.program_cycle_assignments(program_id, cycle_id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.program_sessions
  ADD CONSTRAINT fk_program_sessions_assignment FOREIGN KEY (program_id, cycle_id) REFERENCES public.program_cycle_assignments(program_id, cycle_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.time_entries
  ADD CONSTRAINT fk_time_entries_program_cycle FOREIGN KEY (program_id, cycle_id) REFERENCES public.program_cycle_assignments(program_id, cycle_id) ON DELETE RESTRICT;
