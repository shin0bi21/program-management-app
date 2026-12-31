-- Every lead now comes from the public form, so origin and the staff submitter have no use.
ALTER TABLE public.leads DROP CONSTRAINT leads_origin_source_check;
ALTER TABLE public.leads DROP COLUMN origin;
DROP TYPE public.lead_origin;

ALTER TABLE public.leads ALTER COLUMN submitted_by_role DROP DEFAULT;
ALTER TYPE public.lead_submitter_role RENAME TO lead_submitter_role_old;
CREATE TYPE public.lead_submitter_role AS ENUM ('youth', 'parent', 'guardian');
ALTER TABLE public.leads
  ALTER COLUMN submitted_by_role TYPE public.lead_submitter_role
  USING submitted_by_role::text::public.lead_submitter_role;
DROP TYPE public.lead_submitter_role_old;
