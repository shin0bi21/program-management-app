-- Store audit columns in one order on every table: created_by, updated_by, created_at, updated_at.
-- The audit columns are already last, so moving both timestamps to the end needs no table rebuild:
-- add replacements, copy the values, drop the originals, then restore each NOT NULL constraint and index under its original name.
-- base_table comes first so tables created with LIKE base_table inherit the new order.

-- The enrollment trigger recomputes effective periods on every UPDATE; copying timestamps changes nothing it reads.
ALTER TABLE public.program_enrollments DISABLE TRIGGER program_enrollment_effective_period;

-- base_table
ALTER TABLE public.base_table
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.base_table SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.base_table DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.base_table RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.base_table RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.base_table
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;

-- addresses
ALTER TABLE public.addresses
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.addresses SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.addresses DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.addresses RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.addresses RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.addresses
  ADD CONSTRAINT base_table_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null NOT NULL updated_at;

-- attendance_records
ALTER TABLE public.attendance_records
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.attendance_records SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.attendance_records DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.attendance_records RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.attendance_records RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.attendance_records
  ADD CONSTRAINT attendance_records_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT attendance_records_updated_at_not_null NOT NULL updated_at;

-- contacts
ALTER TABLE public.contacts
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.contacts SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.contacts DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.contacts RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.contacts RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.contacts
  ADD CONSTRAINT base_table_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null NOT NULL updated_at;

-- homepage_images
ALTER TABLE public.homepage_images
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.homepage_images SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.homepage_images DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.homepage_images RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.homepage_images RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.homepage_images
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;
CREATE INDEX idx_homepage_images_display_order ON public.homepage_images USING btree (display_order, created_at);

-- lead_notes
ALTER TABLE public.lead_notes
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.lead_notes SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.lead_notes DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.lead_notes RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.lead_notes RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.lead_notes
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;
CREATE INDEX idx_lead_notes_lead_id_created_at ON public.lead_notes USING btree (lead_id, created_at DESC);

-- leads
ALTER TABLE public.leads
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.leads SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.leads DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.leads RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.leads RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.leads
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;
CREATE INDEX idx_leads_created_at ON public.leads USING btree (created_at DESC);
CREATE INDEX idx_leads_origin_created_at ON public.leads USING btree (origin, created_at DESC);

-- program_cycle_assignments
ALTER TABLE public.program_cycle_assignments
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.program_cycle_assignments SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.program_cycle_assignments DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.program_cycle_assignments RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.program_cycle_assignments RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.program_cycle_assignments
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;

-- program_cycles
ALTER TABLE public.program_cycles
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.program_cycles SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.program_cycles DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.program_cycles RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.program_cycles RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.program_cycles
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;

-- program_enrollments
ALTER TABLE public.program_enrollments
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.program_enrollments SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.program_enrollments DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.program_enrollments RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.program_enrollments RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.program_enrollments
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;

-- program_sessions
ALTER TABLE public.program_sessions
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.program_sessions SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.program_sessions DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.program_sessions RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.program_sessions RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.program_sessions
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;

-- programs
ALTER TABLE public.programs
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.programs SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.programs DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.programs RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.programs RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.programs
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;

-- schools
ALTER TABLE public.schools
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.schools SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.schools DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.schools RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.schools RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.schools
  ADD CONSTRAINT base_table_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null NOT NULL updated_at;

-- session_attachment_has_youth
ALTER TABLE public.session_attachment_has_youth
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.session_attachment_has_youth SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.session_attachment_has_youth DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.session_attachment_has_youth RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.session_attachment_has_youth RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.session_attachment_has_youth
  ADD CONSTRAINT session_attachment_has_youth_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT session_attachment_has_youth_updated_at_not_null NOT NULL updated_at;

-- session_attachments
ALTER TABLE public.session_attachments
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.session_attachments SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.session_attachments DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.session_attachments RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.session_attachments RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.session_attachments
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;
CREATE INDEX idx_session_attachments_session_id ON public.session_attachments USING btree (session_id, created_at DESC);

-- session_note_has_youth
ALTER TABLE public.session_note_has_youth
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.session_note_has_youth SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.session_note_has_youth DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.session_note_has_youth RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.session_note_has_youth RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.session_note_has_youth
  ADD CONSTRAINT session_note_youth_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT session_note_has_youth_updated_at_not_null NOT NULL updated_at;

-- session_notes
ALTER TABLE public.session_notes
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.session_notes SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.session_notes DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.session_notes RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.session_notes RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.session_notes
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;

-- tasks
ALTER TABLE public.tasks
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.tasks SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.tasks DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.tasks RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.tasks RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.tasks
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;

-- time_entries
ALTER TABLE public.time_entries
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.time_entries SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.time_entries DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.time_entries RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.time_entries RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.time_entries
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;

-- user_credentials
ALTER TABLE public.user_credentials
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.user_credentials SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.user_credentials DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.user_credentials RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.user_credentials RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.user_credentials
  ADD CONSTRAINT base_table_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null NOT NULL updated_at;

-- user_has_addresses
ALTER TABLE public.user_has_addresses
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.user_has_addresses SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.user_has_addresses DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.user_has_addresses RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.user_has_addresses RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.user_has_addresses
  ADD CONSTRAINT base_table_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null NOT NULL updated_at;

-- user_has_contacts
ALTER TABLE public.user_has_contacts
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.user_has_contacts SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.user_has_contacts DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.user_has_contacts RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.user_has_contacts RENAME COLUMN updated_at_reordered TO updated_at;
-- user_has_contacts timestamps were the only nullable audit timestamps; no row is null, so they join the NOT NULL contract.
ALTER TABLE public.user_has_contacts
  ADD CONSTRAINT user_has_contacts_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT user_has_contacts_updated_at_not_null NOT NULL updated_at;

-- user_permissions
ALTER TABLE public.user_permissions
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.user_permissions SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.user_permissions DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.user_permissions RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.user_permissions RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.user_permissions
  ADD CONSTRAINT base_table_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null NOT NULL updated_at;

-- user_preferences
ALTER TABLE public.user_preferences
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.user_preferences SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.user_preferences DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.user_preferences RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.user_preferences RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.user_preferences
  ADD CONSTRAINT user_preferences_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT user_preferences_updated_at_not_null NOT NULL updated_at;
CREATE INDEX idx_user_preferences_updated_at ON public.user_preferences USING btree (updated_at DESC);

-- user_program_assignments
ALTER TABLE public.user_program_assignments
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.user_program_assignments SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.user_program_assignments DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.user_program_assignments RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.user_program_assignments RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.user_program_assignments
  ADD CONSTRAINT staff_program_assignments_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT user_program_assignments_updated_at_not_null NOT NULL updated_at;

-- user_role_has_permissions
ALTER TABLE public.user_role_has_permissions
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.user_role_has_permissions SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.user_role_has_permissions DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.user_role_has_permissions RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.user_role_has_permissions RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.user_role_has_permissions
  ADD CONSTRAINT user_role_has_permissions_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT user_role_has_permissions_updated_at_not_null NOT NULL updated_at;

-- user_roles
ALTER TABLE public.user_roles
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.user_roles SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.user_roles DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.user_roles RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.user_roles RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.user_roles
  ADD CONSTRAINT base_table_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null NOT NULL updated_at;

-- users
ALTER TABLE public.users
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.users SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.users DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.users RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.users RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.users
  ADD CONSTRAINT base_table_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null NOT NULL updated_at;

-- youth_profile_notes
ALTER TABLE public.youth_profile_notes
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.youth_profile_notes SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.youth_profile_notes DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.youth_profile_notes RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.youth_profile_notes RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.youth_profile_notes
  ADD CONSTRAINT base_table_created_at_not_null1 NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null1 NOT NULL updated_at;
CREATE INDEX idx_youth_profile_notes_youth_id ON public.youth_profile_notes USING btree (youth_id, created_at DESC);

-- youth_profiles
ALTER TABLE public.youth_profiles
  ADD COLUMN created_at_reordered timestamp with time zone DEFAULT now(),
  ADD COLUMN updated_at_reordered timestamp with time zone DEFAULT now();
UPDATE public.youth_profiles SET created_at_reordered = created_at, updated_at_reordered = updated_at;
ALTER TABLE public.youth_profiles DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.youth_profiles RENAME COLUMN created_at_reordered TO created_at;
ALTER TABLE public.youth_profiles RENAME COLUMN updated_at_reordered TO updated_at;
ALTER TABLE public.youth_profiles
  ADD CONSTRAINT base_table_created_at_not_null NOT NULL created_at,
  ADD CONSTRAINT base_table_updated_at_not_null NOT NULL updated_at;

ALTER TABLE public.program_enrollments ENABLE TRIGGER program_enrollment_effective_period;
