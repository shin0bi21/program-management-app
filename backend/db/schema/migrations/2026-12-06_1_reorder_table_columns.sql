-- Rebuild tables so business columns follow the frontend record order and audit columns come last.
-- PostgreSQL appends ADD COLUMN, so reordering requires copying each table into a rebuilt definition.
-- Every constraint, index, trigger, comment, and foreign key is recreated with its original name.
-- programs also gains the base_table audit columns it previously lacked.

-- 1. Drop foreign keys that point at or from the rebuilt tables.
ALTER TABLE public.attendance_records DROP CONSTRAINT attendance_records_session_id_fkey;
ALTER TABLE public.program_enrollments DROP CONSTRAINT cohort_enrollments_youth_id_fkey;
ALTER TABLE public.program_enrollments DROP CONSTRAINT fk_cohort_enrollments_created_by;
ALTER TABLE public.program_enrollments DROP CONSTRAINT fk_cohort_enrollments_updated_by;
ALTER TABLE public.program_sessions DROP CONSTRAINT fk_cohort_sessions_created_by;
ALTER TABLE public.program_sessions DROP CONSTRAINT fk_cohort_sessions_updated_by;
ALTER TABLE public.user_credentials DROP CONSTRAINT fk_creds_created_by;
ALTER TABLE public.user_credentials DROP CONSTRAINT fk_creds_updated_by;
ALTER TABLE public.lead_notes DROP CONSTRAINT fk_lead_notes_created_by;
ALTER TABLE public.lead_notes DROP CONSTRAINT fk_lead_notes_updated_by;
ALTER TABLE public.program_enrollments DROP CONSTRAINT fk_program_enrollments_assignment;
ALTER TABLE public.program_sessions DROP CONSTRAINT fk_program_sessions_assignment;
ALTER TABLE public.tasks DROP CONSTRAINT fk_tasks_created_by;
ALTER TABLE public.tasks DROP CONSTRAINT fk_tasks_updated_by;
ALTER TABLE public.time_entries DROP CONSTRAINT fk_time_entries_created_by;
ALTER TABLE public.time_entries DROP CONSTRAINT fk_time_entries_cycle;
ALTER TABLE public.time_entries DROP CONSTRAINT fk_time_entries_program_cycle;
ALTER TABLE public.time_entries DROP CONSTRAINT fk_time_entries_updated_by;
ALTER TABLE public.user_credentials DROP CONSTRAINT fk_user_credentials_user;
ALTER TABLE public.lead_notes DROP CONSTRAINT lead_notes_lead_id_fkey;
ALTER TABLE public.leads DROP CONSTRAINT leads_converted_youth_id_fkey;
ALTER TABLE public.program_cycle_assignments DROP CONSTRAINT program_cycle_assignments_program_id_fkey;
ALTER TABLE public.session_attachments DROP CONSTRAINT session_attachments_session_id_fkey;
ALTER TABLE public.session_notes DROP CONSTRAINT session_notes_session_id_fkey;
ALTER TABLE public.user_program_assignments DROP CONSTRAINT staff_program_assignments_program_id_fkey;
ALTER TABLE public.tasks DROP CONSTRAINT tasks_program_id_fkey;
ALTER TABLE public.tasks DROP CONSTRAINT tasks_staff_id_fkey;
ALTER TABLE public.time_entries DROP CONSTRAINT time_entries_program_id_fkey;
ALTER TABLE public.time_entries DROP CONSTRAINT time_entries_session_id_fkey;
ALTER TABLE public.time_entries DROP CONSTRAINT time_entries_staff_id_fkey;
ALTER TABLE public.time_entries DROP CONSTRAINT time_entries_task_id_fkey;

-- 2. Copy each table into its reordered definition.
CREATE TABLE public.leads__reordered (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT leads_id_not_null NOT NULL,
    youth_first_name character varying(120) CONSTRAINT leads_youth_first_name_not_null NOT NULL,
    youth_last_name character varying(120) CONSTRAINT leads_youth_last_name_not_null NOT NULL,
    submitted_by_role public.lead_submitter_role DEFAULT 'staff'::public.lead_submitter_role CONSTRAINT leads_submitted_by_role_not_null NOT NULL,
    school character varying(255) CONSTRAINT leads_school_not_null NOT NULL,
    status public.lead_status DEFAULT 'new'::public.lead_status CONSTRAINT leads_status_not_null NOT NULL,
    status_updated_at timestamp with time zone DEFAULT now() CONSTRAINT leads_status_updated_at_not_null NOT NULL,
    date_of_birth date,
    contact_phone_number character varying(40) CONSTRAINT leads_contact_phone_number_not_null NOT NULL,
    contact_relationship public.contact_type CONSTRAINT leads_contact_relationship_not_null NOT NULL,
    discovery_source public.discovery_source CONSTRAINT leads_discovery_source_not_null NOT NULL,
    notes text,
    origin public.lead_origin CONSTRAINT leads_origin_not_null NOT NULL,
    converted_youth_id uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_updated_at_not_null1 NOT NULL,
    created_by uuid,
    updated_by uuid,
    CONSTRAINT leads_contact_phone_number_check CHECK ((length(TRIM(BOTH FROM contact_phone_number)) > 0)),
    CONSTRAINT leads_origin_source_check CHECK ((((origin = 'external'::public.lead_origin) AND (submitted_by_role = ANY (ARRAY['youth'::public.lead_submitter_role, 'parent'::public.lead_submitter_role, 'guardian'::public.lead_submitter_role]))) OR ((origin = 'internal'::public.lead_origin) AND (submitted_by_role = 'staff'::public.lead_submitter_role)))),
    CONSTRAINT leads_school_check CHECK ((length(TRIM(BOTH FROM school)) > 0)),
    CONSTRAINT leads_youth_first_name_check CHECK ((length(TRIM(BOTH FROM youth_first_name)) > 0)),
    CONSTRAINT leads_youth_last_name_check CHECK ((length(TRIM(BOTH FROM youth_last_name)) > 0))
);
INSERT INTO public.leads__reordered (id, youth_first_name, youth_last_name, submitted_by_role, school, status, status_updated_at, date_of_birth, contact_phone_number, contact_relationship, discovery_source, notes, origin, converted_youth_id, created_at, updated_at, created_by, updated_by)
SELECT id, youth_first_name, youth_last_name, submitted_by_role, school, status, status_updated_at, date_of_birth, contact_phone_number, contact_relationship, discovery_source, notes, origin, converted_youth_id, created_at, updated_at, created_by, updated_by
FROM public.leads;
DROP TABLE public.leads;
ALTER TABLE public.leads__reordered RENAME TO leads;

CREATE TABLE public.lead_notes__reordered (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT lead_notes_id_not_null NOT NULL,
    lead_id uuid CONSTRAINT lead_notes_lead_id_not_null NOT NULL,
    category text CONSTRAINT lead_notes_category_not_null NOT NULL,
    details text CONSTRAINT lead_notes_details_not_null NOT NULL,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_updated_at_not_null1 NOT NULL,
    created_by uuid,
    updated_by uuid,
    CONSTRAINT lead_notes_category_check CHECK ((category = 'follow_up'::text)),
    CONSTRAINT lead_notes_details_check CHECK ((length(btrim(details)) > 0))
);
INSERT INTO public.lead_notes__reordered (id, lead_id, category, details, created_at, updated_at, created_by, updated_by)
SELECT id, lead_id, category, details, created_at, updated_at, created_by, updated_by
FROM public.lead_notes;
DROP TABLE public.lead_notes;
ALTER TABLE public.lead_notes__reordered RENAME TO lead_notes;

CREATE TABLE public.program_enrollments__reordered (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT cohort_enrollments_id_not_null NOT NULL,
    program_id uuid CONSTRAINT program_enrollments_program_id_not_null NOT NULL,
    cycle_id uuid CONSTRAINT program_enrollments_cycle_id_not_null NOT NULL,
    youth_id uuid CONSTRAINT cohort_enrollments_youth_id_not_null NOT NULL,
    enrolled_on date DEFAULT CURRENT_DATE CONSTRAINT cohort_enrollments_enrolled_on_not_null NOT NULL,
    withdrawn_on date,
    effective_period daterange DEFAULT 'empty'::daterange CONSTRAINT program_enrollments_effective_period_not_null NOT NULL,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_updated_at_not_null1 NOT NULL,
    created_by uuid,
    updated_by uuid,
    CONSTRAINT cohort_enrollments_check CHECK (((withdrawn_on IS NULL) OR (withdrawn_on >= enrolled_on)))
);
INSERT INTO public.program_enrollments__reordered (id, program_id, cycle_id, youth_id, enrolled_on, withdrawn_on, effective_period, created_at, updated_at, created_by, updated_by)
SELECT id, program_id, cycle_id, youth_id, enrolled_on, withdrawn_on, effective_period, created_at, updated_at, created_by, updated_by
FROM public.program_enrollments;
DROP TABLE public.program_enrollments;
ALTER TABLE public.program_enrollments__reordered RENAME TO program_enrollments;

CREATE TABLE public.program_sessions__reordered (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT cohort_sessions_id_not_null NOT NULL,
    program_id uuid CONSTRAINT program_sessions_program_id_not_null NOT NULL,
    cycle_id uuid CONSTRAINT program_sessions_cycle_id_not_null NOT NULL,
    title character varying(160) CONSTRAINT program_sessions_title_not_null NOT NULL,
    date date CONSTRAINT program_sessions_date_not_null NOT NULL,
    start_time time without time zone CONSTRAINT program_sessions_start_time_not_null NOT NULL,
    end_time time without time zone CONSTRAINT program_sessions_end_time_not_null NOT NULL,
    session_type public.session_type DEFAULT 'Regular'::public.session_type CONSTRAINT program_sessions_session_type_not_null NOT NULL,
    cancelled_at timestamp with time zone,
    description text,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_updated_at_not_null1 NOT NULL,
    created_by uuid,
    updated_by uuid,
    CONSTRAINT program_sessions_date_check CHECK (((date >= '0001-01-01'::date) AND (date <= '9999-12-31'::date))),
    CONSTRAINT program_sessions_time_check CHECK (((end_time > start_time) AND (end_time < '24:00:00'::time without time zone) AND (EXTRACT(second FROM start_time) = (0)::numeric) AND (EXTRACT(second FROM end_time) = (0)::numeric))),
    CONSTRAINT program_sessions_title_check CHECK (((title IS NULL) OR (length(btrim((title)::text)) > 0))),
    CONSTRAINT program_sessions_title_nonempty_check CHECK ((btrim((title)::text) <> ''::text))
);
INSERT INTO public.program_sessions__reordered (id, program_id, cycle_id, title, date, start_time, end_time, session_type, cancelled_at, description, created_at, updated_at, created_by, updated_by)
SELECT id, program_id, cycle_id, title, date, start_time, end_time, session_type, cancelled_at, description, created_at, updated_at, created_by, updated_by
FROM public.program_sessions;
DROP TABLE public.program_sessions;
ALTER TABLE public.program_sessions__reordered RENAME TO program_sessions;

CREATE TABLE public.time_entries__reordered (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT time_entries_id_not_null NOT NULL,
    staff_id uuid CONSTRAINT time_entries_staff_id_not_null NOT NULL,
    date date CONSTRAINT time_entries_work_date_not_null NOT NULL,
    cycle_id uuid CONSTRAINT time_entries_cycle_id_not_null NOT NULL,
    program_id uuid CONSTRAINT time_entries_program_id_not_null NOT NULL,
    category text CONSTRAINT time_entries_task_not_null NOT NULL,
    hours numeric(5,2) CONSTRAINT time_entries_hours_not_null NOT NULL,
    note text CONSTRAINT time_entries_note_not_null NOT NULL,
    session_id uuid,
    task_id uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_updated_at_not_null1 NOT NULL,
    created_by uuid,
    updated_by uuid,
    CONSTRAINT time_entries_category_check CHECK ((category = ANY (ARRAY['session'::text, 'planning_prep'::text, 'meeting'::text, 'accounting'::text, 'marketing'::text, 'outreach'::text, 'maintenance'::text, 'other'::text]))),
    CONSTRAINT time_entries_hours_check CHECK (((hours > (0)::numeric) AND (hours <= (24)::numeric))),
    CONSTRAINT time_entries_note_check CHECK ((length(TRIM(BOTH FROM note)) > 0)),
    CONSTRAINT time_entries_session_category_check CHECK (((session_id IS NULL) OR (category = 'session'::text))),
    CONSTRAINT time_entries_single_source_check CHECK ((num_nonnulls(task_id, session_id) <= 1))
);
INSERT INTO public.time_entries__reordered (id, staff_id, date, cycle_id, program_id, category, hours, note, session_id, task_id, created_at, updated_at, created_by, updated_by)
SELECT id, staff_id, date, cycle_id, program_id, category, hours, note, session_id, task_id, created_at, updated_at, created_by, updated_by
FROM public.time_entries;
DROP TABLE public.time_entries;
ALTER TABLE public.time_entries__reordered RENAME TO time_entries;

CREATE TABLE public.user_credentials__reordered (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT user_credentials_id_not_null NOT NULL,
    user_id uuid CONSTRAINT user_credentials_user_id_not_null NOT NULL,
    email character varying(255) CONSTRAINT user_credentials_email_not_null NOT NULL,
    status public.account_status DEFAULT 'invited'::public.account_status CONSTRAINT user_credentials_status_not_null NOT NULL,
    password_hash character varying(255) CONSTRAINT user_credentials_password_hash_not_null NOT NULL,
    email_verified boolean DEFAULT false,
    last_login timestamp with time zone,
    failed_login_attempts smallint DEFAULT 0,
    locked_until timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null NOT NULL,
    updated_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_updated_at_not_null NOT NULL,
    created_by uuid,
    updated_by uuid,
    CONSTRAINT user_credentials_email_check CHECK (((email)::text ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'::text)),
    CONSTRAINT user_credentials_failed_login_attempts_check CHECK ((failed_login_attempts >= 0))
);
INSERT INTO public.user_credentials__reordered (id, user_id, email, status, password_hash, email_verified, last_login, failed_login_attempts, locked_until, created_at, updated_at, created_by, updated_by)
SELECT id, user_id, email, status, password_hash, email_verified, last_login, failed_login_attempts, locked_until, created_at, updated_at, created_by, updated_by
FROM public.user_credentials;
DROP TABLE public.user_credentials;
ALTER TABLE public.user_credentials__reordered RENAME TO user_credentials;

CREATE TABLE public.programs__reordered (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT programs_id_not_null NOT NULL,
    title character varying(120) CONSTRAINT programs_title_not_null NOT NULL,
    type text DEFAULT 'youth'::text CONSTRAINT programs_kind_not_null NOT NULL,
    min_age smallint,
    max_age smallint,
    enrollment_required boolean DEFAULT true,
    description text,
    default_day_of_week text,
    default_start_time time without time zone,
    default_end_time time without time zone,
    LIKE public.base_table INCLUDING ALL,
    CONSTRAINT programs_age_range_check CHECK ((((min_age IS NULL) AND (max_age IS NULL)) OR ((min_age IS NOT NULL) AND (max_age IS NOT NULL) AND (min_age >= 0) AND (max_age <= 30) AND (min_age <= max_age)))),
    CONSTRAINT programs_default_day_of_week_check CHECK ((default_day_of_week = ANY (ARRAY['sunday'::text, 'monday'::text, 'tuesday'::text, 'wednesday'::text, 'thursday'::text, 'friday'::text, 'saturday'::text]))),
    CONSTRAINT programs_default_session_time_order CHECK ((default_end_time > default_start_time)),
    CONSTRAINT programs_default_time_minutes_check CHECK (((EXTRACT(second FROM default_start_time) = (0)::numeric) AND (EXTRACT(second FROM default_end_time) = (0)::numeric))),
    CONSTRAINT programs_schedule_defaults_check CHECK ((num_nonnulls(default_day_of_week, default_start_time, default_end_time) = ANY (ARRAY[0, 3]))),
    CONSTRAINT programs_title_check CHECK ((length(btrim((title)::text)) > 0)),
    CONSTRAINT programs_type_check CHECK ((type = ANY (ARRAY['youth'::text, 'internal'::text]))),
    CONSTRAINT programs_type_settings_check CHECK ((((type = 'youth'::text) AND (enrollment_required IS NOT NULL)) OR ((type = 'internal'::text) AND (enrollment_required IS NULL) AND (min_age IS NULL) AND (max_age IS NULL) AND (default_day_of_week IS NULL))))
);
INSERT INTO public.programs__reordered (id, title, type, min_age, max_age, enrollment_required, description, default_day_of_week, default_start_time, default_end_time)
SELECT id, title, type, min_age, max_age, enrollment_required, description, default_day_of_week, default_start_time, default_end_time
FROM public.programs;
DROP TABLE public.programs;
ALTER TABLE public.programs__reordered RENAME TO programs;

CREATE TABLE public.tasks__reordered (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT tasks_id_not_null NOT NULL,
    staff_id uuid CONSTRAINT tasks_staff_id_not_null NOT NULL,
    title text CONSTRAINT tasks_title_not_null NOT NULL,
    program_id uuid CONSTRAINT tasks_program_id_not_null NOT NULL,
    category text CONSTRAINT tasks_category_not_null NOT NULL,
    start_date date CONSTRAINT tasks_start_date_not_null NOT NULL,
    due_date date CONSTRAINT tasks_due_date_not_null NOT NULL,
    state text DEFAULT 'open'::text CONSTRAINT tasks_status_not_null NOT NULL,
    completed_at timestamp with time zone,
    details text,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_updated_at_not_null1 NOT NULL,
    created_by uuid,
    updated_by uuid,
    CONSTRAINT tasks_category_check CHECK ((category = ANY (ARRAY['session'::text, 'planning_prep'::text, 'meeting'::text, 'accounting'::text, 'marketing'::text, 'outreach'::text, 'maintenance'::text, 'other'::text]))),
    CONSTRAINT tasks_date_order_check CHECK ((start_date <= due_date)),
    CONSTRAINT tasks_state_check CHECK ((state = ANY (ARRAY['open'::text, 'closed'::text]))),
    CONSTRAINT tasks_title_check CHECK ((length(TRIM(BOTH FROM title)) > 0))
);
INSERT INTO public.tasks__reordered (id, staff_id, title, program_id, category, start_date, due_date, state, completed_at, details, created_at, updated_at, created_by, updated_by)
SELECT id, staff_id, title, program_id, category, start_date, due_date, state, completed_at, details, created_at, updated_at, created_by, updated_by
FROM public.tasks;
DROP TABLE public.tasks;
ALTER TABLE public.tasks__reordered RENAME TO tasks;

-- 3. Restore keys, unique and exclusion constraints, indexes, triggers, and comments.
ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT cohort_enrollments_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.program_sessions
    ADD CONSTRAINT cohort_sessions_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.lead_notes
    ADD CONSTRAINT lead_notes_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_converted_youth_id_key UNIQUE (converted_youth_id);
ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT program_enrollments_one_program_per_youth EXCLUDE USING gist (youth_id WITH =, program_id WITH <>, effective_period WITH &&);
ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_title_key UNIQUE (title);
ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT time_entries_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT uq_program_enrollments_program_cycle_youth UNIQUE (program_id, cycle_id, youth_id);
ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT user_credentials_email_key UNIQUE (email);
ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT user_credentials_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT user_credentials_user_id_key UNIQUE (user_id);
COMMENT ON COLUMN public.program_enrollments.effective_period IS 'Trigger-maintained enrollment/cycle date intersection; empty for open-attendance programs.';
CREATE INDEX idx_cohort_enrollments_youth_id ON public.program_enrollments USING btree (youth_id);
CREATE INDEX idx_lead_notes_lead_id_created_at ON public.lead_notes USING btree (lead_id, created_at DESC);
CREATE INDEX idx_leads_converted_youth_id ON public.leads USING btree (converted_youth_id);
CREATE INDEX idx_leads_created_at ON public.leads USING btree (created_at DESC);
CREATE INDEX idx_leads_created_by ON public.leads USING btree (created_by);
CREATE INDEX idx_leads_origin ON public.leads USING btree (origin);
CREATE INDEX idx_leads_origin_created_at ON public.leads USING btree (origin, created_at DESC);
CREATE INDEX idx_leads_status ON public.leads USING btree (status);
CREATE INDEX idx_program_enrollments_program_cycle ON public.program_enrollments USING btree (program_id, cycle_id);
CREATE INDEX idx_program_sessions_date_time ON public.program_sessions USING btree (date, start_time);
CREATE INDEX idx_program_sessions_program_cycle ON public.program_sessions USING btree (program_id, cycle_id);
CREATE INDEX idx_tasks_category_state ON public.tasks USING btree (category, state);
CREATE INDEX idx_tasks_date_range ON public.tasks USING btree (start_date, due_date);
CREATE INDEX idx_tasks_program ON public.tasks USING btree (program_id) WHERE (program_id IS NOT NULL);
CREATE INDEX idx_tasks_staff ON public.tasks USING btree (staff_id, start_date, due_date);
CREATE INDEX idx_time_entries_category_date ON public.time_entries USING btree (category, date);
CREATE INDEX idx_time_entries_cycle_date ON public.time_entries USING btree (cycle_id, date);
CREATE INDEX idx_time_entries_program_date ON public.time_entries USING btree (program_id, date);
CREATE INDEX idx_time_entries_session_id ON public.time_entries USING btree (session_id) WHERE (session_id IS NOT NULL);
CREATE INDEX idx_time_entries_staff_date ON public.time_entries USING btree (staff_id, date);
CREATE INDEX idx_time_entries_task_id ON public.time_entries USING btree (task_id) WHERE (task_id IS NOT NULL);
CREATE INDEX idx_user_credentials_email ON public.user_credentials USING btree (email);
CREATE INDEX idx_user_credentials_status ON public.user_credentials USING btree (status);
CREATE INDEX idx_user_credentials_user_id ON public.user_credentials USING btree (user_id);
CREATE UNIQUE INDEX uq_program_sessions_program_cycle_title_start ON public.program_sessions USING btree (program_id, cycle_id, title, date, start_time) NULLS NOT DISTINCT;
CREATE TRIGGER program_enrollment_effective_period BEFORE INSERT OR UPDATE ON public.program_enrollments FOR EACH ROW EXECUTE FUNCTION public.set_enrollment_effective_period();
CREATE TRIGGER program_mode_refreshes_enrollments AFTER UPDATE OF enrollment_required ON public.programs FOR EACH ROW WHEN ((old.enrollment_required IS DISTINCT FROM new.enrollment_required)) EXECUTE FUNCTION public.refresh_enrollment_effective_periods();
CREATE TRIGGER program_sessions_within_cycle_dates BEFORE INSERT OR UPDATE OF program_id, cycle_id, date ON public.program_sessions FOR EACH ROW EXECUTE FUNCTION public.enforce_session_within_cycle_dates();

-- 4. Restore foreign keys.
ALTER TABLE ONLY public.attendance_records
    ADD CONSTRAINT attendance_records_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.program_sessions(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT cohort_enrollments_youth_id_fkey FOREIGN KEY (youth_id) REFERENCES public.youth_profiles(user_id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT fk_cohort_enrollments_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT fk_cohort_enrollments_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.program_sessions
    ADD CONSTRAINT fk_cohort_sessions_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.program_sessions
    ADD CONSTRAINT fk_cohort_sessions_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT fk_creds_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT fk_creds_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.lead_notes
    ADD CONSTRAINT fk_lead_notes_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.lead_notes
    ADD CONSTRAINT fk_lead_notes_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT fk_program_enrollments_assignment FOREIGN KEY (program_id, cycle_id) REFERENCES public.program_cycle_assignments(program_id, cycle_id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.program_sessions
    ADD CONSTRAINT fk_program_sessions_assignment FOREIGN KEY (program_id, cycle_id) REFERENCES public.program_cycle_assignments(program_id, cycle_id) ON DELETE CASCADE;
ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT fk_tasks_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT fk_tasks_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT fk_time_entries_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT fk_time_entries_cycle FOREIGN KEY (cycle_id) REFERENCES public.program_cycles(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT fk_time_entries_program_cycle FOREIGN KEY (program_id, cycle_id) REFERENCES public.program_cycle_assignments(program_id, cycle_id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT fk_time_entries_updated_by FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT fk_user_credentials_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.lead_notes
    ADD CONSTRAINT lead_notes_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_converted_youth_id_fkey FOREIGN KEY (converted_youth_id) REFERENCES public.youth_profiles(user_id) ON DELETE SET NULL;
ALTER TABLE ONLY public.program_cycle_assignments
    ADD CONSTRAINT program_cycle_assignments_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.session_attachments
    ADD CONSTRAINT session_attachments_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.program_sessions(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.session_notes
    ADD CONSTRAINT session_notes_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.program_sessions(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.user_program_assignments
    ADD CONSTRAINT staff_program_assignments_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES public.users(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT time_entries_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT time_entries_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.program_sessions(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT time_entries_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES public.users(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT time_entries_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;
