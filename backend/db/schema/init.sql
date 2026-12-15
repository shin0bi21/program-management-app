--
-- PostgreSQL database dump
--

\restrict eECIOKag5oTaIiRXJiUzllVax8RqktpGLQRo0wrwcQmc22DaqP6cCQPRP8whTXT

-- Dumped from database version 18.7
-- Dumped by pg_dump version 18.7

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS '';


--
-- Name: btree_gist; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;


--
-- Name: EXTENSION btree_gist; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION btree_gist IS 'support for indexing common datatypes in GiST';


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: account_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.account_status AS ENUM (
    'invited',
    'active',
    'inactive'
);


--
-- Name: attendance_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.attendance_status AS ENUM (
    'present',
    'absent',
    'late',
    'excused'
);


--
-- Name: contact_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.contact_type AS ENUM (
    'parent',
    'sibling',
    'guardian'
);


--
-- Name: discovery_source; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.discovery_source AS ENUM (
    'online',
    'friend_family',
    'school',
    'community_outreach',
    'other'
);


--
-- Name: lead_origin; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.lead_origin AS ENUM (
    'external',
    'internal'
);


--
-- Name: lead_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.lead_status AS ENUM (
    'new',
    'contacted',
    'eligible',
    'ineligible',
    'deferred',
    'closed',
    'signed_up'
);


--
-- Name: lead_submitter_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.lead_submitter_role AS ENUM (
    'youth',
    'parent',
    'guardian',
    'staff'
);


--
-- Name: session_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.session_type AS ENUM (
    'Regular',
    'Guest Speaker',
    'Field Trip'
);


--
-- Name: audit_context(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_context(OUT transaction_id uuid, OUT user_id uuid) RETURNS record
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
BEGIN
  user_id := NULLIF(current_setting('app.audit_user_id', true), '')::uuid;
  IF current_setting('app.audit_writes', true) IS DISTINCT FROM 'on' THEN
    IF pg_trigger_depth() = 1 THEN
      RAISE EXCEPTION 'Writes to audited tables must run in a data service transaction';
    END IF;
    RETURN;
  END IF;

  transaction_id := NULLIF(current_setting('app.audit_transaction_id', true), '')::uuid;
  IF transaction_id IS NULL THEN
    transaction_id := gen_random_uuid();
    PERFORM set_config('app.audit_transaction_id', transaction_id::text, true);
  END IF;
END;
$$;


--
-- Name: audit_row_values(jsonb, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_row_values(row_data jsonb, excluded text[]) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    AS $$
  SELECT row_data - ARRAY['created_by', 'created_at'] - COALESCE(excluded, '{}'::text[])
$$;


--
-- Name: enable_audit(regclass, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enable_audit(target regclass, excluded text[] DEFAULT '{}'::text[]) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  arguments text := COALESCE((SELECT string_agg(quote_literal(column_name), ', ') FROM unnest(excluded) AS column_name), '');
BEGIN
  EXECUTE format(
    'CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION stamp_audit_columns(%s)',
    target, arguments
  );
  EXECUTE format(
    'CREATE TRIGGER audit_change AFTER INSERT OR UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION record_audit_change(%s)',
    target, arguments
  );
END;
$$;


--
-- Name: enforce_cycle_dates_contain_sessions(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_cycle_dates_contain_sessions() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM program_sessions session
    INNER JOIN programs program ON program.id = session.program_id
    WHERE session.cycle_id = NEW.id
      AND (
        session.date < NEW.starts_on
        OR session.date > NEW.ends_on
      )
  ) THEN
    RAISE EXCEPTION 'Cycle dates must contain all existing sessions'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: enforce_session_attachment_has_youth_in_roster(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_session_attachment_has_youth_in_roster() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM session_attachments sa
        INNER JOIN program_sessions cs ON cs.id = sa.session_id
        INNER JOIN programs p ON p.id = cs.program_id
        WHERE sa.id = NEW.attachment_id
          AND (
            (
                p.enrollment_required
                AND EXISTS (
                    SELECT 1
                    FROM program_enrollments ce
                    WHERE ce.program_id = cs.program_id AND ce.cycle_id = cs.cycle_id
                      AND ce.youth_id = NEW.youth_id
                      AND ce.enrolled_on <= cs.date
                      AND (
                          ce.withdrawn_on IS NULL
                          OR ce.withdrawn_on > cs.date
                      )
                )
            )
            OR (
                NOT p.enrollment_required
                AND EXISTS (
                    SELECT 1
                    FROM attendance_records ar
                    WHERE ar.session_id = cs.id
                      AND ar.youth_id = NEW.youth_id
                      AND ar.status = 'present'
                )
            )
          )
    ) THEN
        RAISE EXCEPTION 'Session attachments can only reference youth in the session roster'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: enforce_session_note_has_youth_in_roster(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_session_note_has_youth_in_roster() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM session_notes sn
        INNER JOIN program_sessions cs ON cs.id = sn.session_id
        INNER JOIN programs p ON p.id = cs.program_id
        WHERE sn.id = NEW.note_id
          AND (
            (
                p.enrollment_required
                AND EXISTS (
                    SELECT 1
                    FROM program_enrollments ce
                    WHERE ce.program_id = cs.program_id AND ce.cycle_id = cs.cycle_id
                      AND ce.youth_id = NEW.youth_id
                      AND ce.enrolled_on <= cs.date
                      AND (
                          ce.withdrawn_on IS NULL
                          OR ce.withdrawn_on > cs.date
                      )
                )
            )
            OR (
                NOT p.enrollment_required
                AND EXISTS (
                    SELECT 1
                    FROM attendance_records ar
                    WHERE ar.session_id = cs.id
                      AND ar.youth_id = NEW.youth_id
                      AND ar.status = 'present'
                )
            )
          )
    ) THEN
        RAISE EXCEPTION 'Session notes can only reference youth in the session roster'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: enforce_session_within_cycle_dates(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_session_within_cycle_dates() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  cycle_starts_on DATE;
  cycle_ends_on DATE;
BEGIN
  SELECT cycle.starts_on, cycle.ends_on
  INTO cycle_starts_on, cycle_ends_on
  FROM program_cycles cycle
  CROSS JOIN programs program
  WHERE cycle.id = NEW.cycle_id AND program.id = NEW.program_id;

  IF NEW.date < cycle_starts_on
     OR NEW.date > cycle_ends_on THEN
    RAISE EXCEPTION 'Session must fall within its program cycle date range'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: record_audit_change(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_audit_change() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  context record := audit_context();
  old_values jsonb := CASE WHEN TG_OP <> 'INSERT' THEN audit_row_values(to_jsonb(OLD), TG_ARGV) END;
  new_values jsonb := CASE WHEN TG_OP <> 'DELETE' THEN audit_row_values(to_jsonb(NEW), TG_ARGV) END;
BEGIN
  IF context.transaction_id IS NULL OR old_values IS NOT DISTINCT FROM new_values THEN
    RETURN NULL;
  END IF;

  INSERT INTO audit_log (transaction_id, changes, created_by)
  VALUES (context.transaction_id, jsonb_build_array(jsonb_build_object(
    'table', TG_TABLE_NAME,
    'old', old_values,
    'new', new_values
  )), context.user_id)
  ON CONFLICT (transaction_id) DO UPDATE SET changes = audit_log.changes || EXCLUDED.changes;
  RETURN NULL;
END;
$$;


--
-- Name: refresh_enrollment_effective_periods(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.refresh_enrollment_effective_periods() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  enrollment_id uuid;
BEGIN
  FOR enrollment_id IN
    SELECT id
    FROM program_enrollments
    WHERE (TG_TABLE_NAME = 'programs' AND program_id = NEW.id)
      OR (TG_TABLE_NAME = 'program_cycles' AND cycle_id = NEW.id)
    ORDER BY youth_id, id
  LOOP
    UPDATE program_enrollments
    SET effective_period = effective_period
    WHERE id = enrollment_id;
  END LOOP;

  RETURN NULL;
END;
$$;


--
-- Name: set_enrollment_effective_period(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_enrollment_effective_period() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  requires_enrollment boolean;
  cycle_starts_on date;
  cycle_ends_on date;
BEGIN
  UPDATE programs
  SET enrollment_required = enrollment_required
  WHERE id = NEW.program_id
  RETURNING enrollment_required INTO requires_enrollment;

  UPDATE program_cycles
  SET title = title
  WHERE id = NEW.cycle_id
  RETURNING starts_on, ends_on INTO cycle_starts_on, cycle_ends_on;

  NEW.effective_period := 'empty'::daterange;
  IF requires_enrollment
    AND cycle_starts_on IS NOT NULL
    AND NEW.enrolled_on IS NOT NULL
    AND (NEW.withdrawn_on IS NULL OR NEW.withdrawn_on >= NEW.enrolled_on)
  THEN
    NEW.effective_period := daterange(NEW.enrolled_on, NEW.withdrawn_on, '[)')
      * daterange(cycle_starts_on, cycle_ends_on, '[]');
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: stamp_audit_columns(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.stamp_audit_columns() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  context record;
  previous jsonb;
BEGIN
  IF pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;
  context := audit_context();
  IF context.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    RETURN jsonb_populate_record(NEW, jsonb_build_object(
      'created_by', context.user_id, 'created_at', now()
    ));
  END IF;

  previous := to_jsonb(OLD);
  RETURN jsonb_populate_record(NEW, jsonb_build_object(
    'created_by', previous->'created_by', 'created_at', previous->'created_at'
  ));
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: addresses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.addresses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    address character varying(255) NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null NOT NULL,
    CONSTRAINT addresses_address_check CHECK ((length(TRIM(BOTH FROM address)) > 0))
);


--
-- Name: attendance_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.attendance_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    session_id uuid NOT NULL,
    youth_id uuid NOT NULL,
    status public.attendance_status NOT NULL,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_log (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT audit_log_id_not_null1 NOT NULL,
    transaction_id uuid CONSTRAINT audit_log_transaction_id_not_null1 NOT NULL,
    changes jsonb NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT audit_log_created_at_not_null1 NOT NULL
);


--
-- Name: auth_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auth_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event character varying(50) NOT NULL,
    user_id uuid,
    email text,
    ip_hash text,
    device_fingerprint_hash text,
    metadata jsonb,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT auth_log_event_check CHECK (((event)::text = ANY (ARRAY[('login_success'::character varying)::text, ('login_failure'::character varying)::text, ('account_locked'::character varying)::text, ('2fa_sent'::character varying)::text, ('2fa_resent'::character varying)::text, ('2fa_verified'::character varying)::text, ('2fa_failed'::character varying)::text, ('trusted_device_added'::character varying)::text, ('logout'::character varying)::text, ('password_reset_requested'::character varying)::text, ('password_reset_completed'::character varying)::text, ('token_reuse_detected'::character varying)::text])))
);


--
-- Name: base_table; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.base_table (
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL
);


--
-- Name: contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    phone_number character varying(50),
    type public.contact_type DEFAULT 'parent'::public.contact_type NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null NOT NULL,
    CONSTRAINT contacts_phone_number_check CHECK (((phone_number IS NULL) OR ((phone_number)::text ~ '^[+]?[(]?[0-9]{1,4}[)]?[-\s\.]?[(]?[0-9]{1,4}[)]?[-\s\.]?[0-9]{1,9}$'::text)))
);


--
-- Name: homepage_images; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.homepage_images (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    storage_key text,
    public_path text,
    alt_text character varying(300) NOT NULL,
    caption character varying(500) NOT NULL,
    display_order integer NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT homepage_images_check CHECK ((num_nonnulls(storage_key, public_path) = 1)),
    CONSTRAINT homepage_images_display_order_check CHECK ((display_order >= 0))
);


--
-- Name: lead_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lead_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    lead_id uuid NOT NULL,
    category text NOT NULL,
    details text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT lead_notes_category_check CHECK ((category = 'follow_up'::text)),
    CONSTRAINT lead_notes_details_check CHECK ((length(btrim(details)) > 0))
);


--
-- Name: leads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.leads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    youth_first_name character varying(120) NOT NULL,
    youth_last_name character varying(120) NOT NULL,
    submitted_by_role public.lead_submitter_role DEFAULT 'staff'::public.lead_submitter_role NOT NULL,
    school character varying(255) NOT NULL,
    status public.lead_status DEFAULT 'new'::public.lead_status NOT NULL,
    status_updated_at timestamp with time zone DEFAULT now() NOT NULL,
    date_of_birth date,
    contact_phone_number character varying(40) NOT NULL,
    contact_relationship public.contact_type NOT NULL,
    discovery_source public.discovery_source NOT NULL,
    notes text,
    origin public.lead_origin NOT NULL,
    converted_youth_id uuid,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT leads_contact_phone_number_check CHECK ((length(TRIM(BOTH FROM contact_phone_number)) > 0)),
    CONSTRAINT leads_origin_source_check CHECK ((((origin = 'external'::public.lead_origin) AND (submitted_by_role = ANY (ARRAY['youth'::public.lead_submitter_role, 'parent'::public.lead_submitter_role, 'guardian'::public.lead_submitter_role]))) OR ((origin = 'internal'::public.lead_origin) AND (submitted_by_role = 'staff'::public.lead_submitter_role)))),
    CONSTRAINT leads_school_check CHECK ((length(TRIM(BOTH FROM school)) > 0)),
    CONSTRAINT leads_youth_first_name_check CHECK ((length(TRIM(BOTH FROM youth_first_name)) > 0)),
    CONSTRAINT leads_youth_last_name_check CHECK ((length(TRIM(BOTH FROM youth_last_name)) > 0))
);


--
-- Name: program_cycle_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.program_cycle_assignments (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT program_cycle_assignments_new_id_not_null NOT NULL,
    program_id uuid CONSTRAINT program_cycle_assignments_new_program_id_not_null NOT NULL,
    cycle_id uuid CONSTRAINT program_cycle_assignments_new_cycle_id_not_null NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL
);


--
-- Name: program_cycles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.program_cycles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title character varying(120) NOT NULL,
    starts_on date NOT NULL,
    ends_on date NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT program_cycles_check CHECK ((ends_on >= starts_on)),
    CONSTRAINT program_cycles_title_check CHECK ((length(btrim((title)::text)) > 0))
);


--
-- Name: program_enrollments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.program_enrollments (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT cohort_enrollments_id_not_null NOT NULL,
    program_id uuid NOT NULL,
    cycle_id uuid NOT NULL,
    youth_id uuid CONSTRAINT cohort_enrollments_youth_id_not_null NOT NULL,
    enrolled_on date DEFAULT CURRENT_DATE CONSTRAINT cohort_enrollments_enrolled_on_not_null NOT NULL,
    withdrawn_on date,
    effective_period daterange DEFAULT 'empty'::daterange NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT cohort_enrollments_check CHECK (((withdrawn_on IS NULL) OR (withdrawn_on >= enrolled_on)))
);


--
-- Name: COLUMN program_enrollments.effective_period; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.program_enrollments.effective_period IS 'Trigger-maintained enrollment/cycle date intersection; empty for open-attendance programs.';


--
-- Name: program_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.program_sessions (
    id uuid DEFAULT gen_random_uuid() CONSTRAINT cohort_sessions_id_not_null NOT NULL,
    program_id uuid NOT NULL,
    cycle_id uuid NOT NULL,
    title character varying(160) NOT NULL,
    date date NOT NULL,
    start_time time without time zone NOT NULL,
    end_time time without time zone NOT NULL,
    session_type public.session_type DEFAULT 'Regular'::public.session_type NOT NULL,
    cancelled_at timestamp with time zone,
    description text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT program_sessions_date_check CHECK (((date >= '0001-01-01'::date) AND (date <= '9999-12-31'::date))),
    CONSTRAINT program_sessions_time_check CHECK (((end_time > start_time) AND (end_time < '24:00:00'::time without time zone) AND (EXTRACT(second FROM start_time) = (0)::numeric) AND (EXTRACT(second FROM end_time) = (0)::numeric))),
    CONSTRAINT program_sessions_title_check CHECK (((title IS NULL) OR (length(btrim((title)::text)) > 0))),
    CONSTRAINT program_sessions_title_nonempty_check CHECK ((btrim((title)::text) <> ''::text))
);


--
-- Name: programs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.programs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title character varying(120) NOT NULL,
    type text DEFAULT 'youth'::text CONSTRAINT programs_kind_not_null NOT NULL,
    min_age smallint,
    max_age smallint,
    enrollment_required boolean DEFAULT true,
    description text,
    default_day_of_week text,
    default_start_time time without time zone,
    default_end_time time without time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT programs_age_range_check CHECK ((((min_age IS NULL) AND (max_age IS NULL)) OR ((min_age IS NOT NULL) AND (max_age IS NOT NULL) AND (min_age >= 0) AND (max_age <= 30) AND (min_age <= max_age)))),
    CONSTRAINT programs_default_day_of_week_check CHECK ((default_day_of_week = ANY (ARRAY['sunday'::text, 'monday'::text, 'tuesday'::text, 'wednesday'::text, 'thursday'::text, 'friday'::text, 'saturday'::text]))),
    CONSTRAINT programs_default_session_time_order CHECK ((default_end_time > default_start_time)),
    CONSTRAINT programs_default_time_minutes_check CHECK (((EXTRACT(second FROM default_start_time) = (0)::numeric) AND (EXTRACT(second FROM default_end_time) = (0)::numeric))),
    CONSTRAINT programs_schedule_defaults_check CHECK ((num_nonnulls(default_day_of_week, default_start_time, default_end_time) = ANY (ARRAY[0, 3]))),
    CONSTRAINT programs_title_check CHECK ((length(btrim((title)::text)) > 0)),
    CONSTRAINT programs_type_check CHECK ((type = ANY (ARRAY['youth'::text, 'internal'::text]))),
    CONSTRAINT programs_type_settings_check CHECK ((((type = 'youth'::text) AND (enrollment_required IS NOT NULL)) OR ((type = 'internal'::text) AND (enrollment_required IS NULL) AND (min_age IS NULL) AND (max_age IS NULL) AND (default_day_of_week IS NULL))))
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    id integer NOT NULL,
    version character varying(255) NOT NULL,
    name text,
    applied_at timestamp with time zone DEFAULT now() NOT NULL,
    checksum character varying(64)
);


--
-- Name: schema_migrations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.schema_migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: schema_migrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.schema_migrations_id_seq OWNED BY public.schema_migrations.id;


--
-- Name: schools; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schools (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null NOT NULL
);


--
-- Name: session_attachment_has_youth; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.session_attachment_has_youth (
    attachment_id uuid NOT NULL,
    youth_id uuid NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: session_attachments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.session_attachments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    session_id uuid NOT NULL,
    title character varying(160) NOT NULL,
    description text,
    storage_key text NOT NULL,
    original_filename character varying(255) NOT NULL,
    mime_type character varying(255) NOT NULL,
    file_size bigint NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT session_attachments_file_size_check CHECK ((file_size > 0)),
    CONSTRAINT session_attachments_original_filename_check CHECK ((length(btrim((original_filename)::text)) > 0)),
    CONSTRAINT session_attachments_title_check CHECK ((length(btrim((title)::text)) > 0))
);


--
-- Name: session_note_has_youth; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.session_note_has_youth (
    note_id uuid CONSTRAINT session_note_youth_note_id_not_null NOT NULL,
    youth_id uuid CONSTRAINT session_note_youth_youth_id_not_null NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT session_note_youth_created_at_not_null NOT NULL
);


--
-- Name: session_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.session_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    session_id uuid NOT NULL,
    category character varying(32) NOT NULL,
    details text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT session_notes_category_check CHECK (((category)::text = ANY (ARRAY[('general'::character varying)::text, ('attendance'::character varying)::text, ('behaviour'::character varying)::text, ('achievement'::character varying)::text]))),
    CONSTRAINT session_notes_details_check CHECK ((length(btrim(details)) > 0))
);


--
-- Name: system_revoked_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.system_revoked_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    jti character varying(255) NOT NULL,
    user_id uuid NOT NULL,
    token_hash character varying(255) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    blacklisted_at timestamp with time zone DEFAULT now(),
    reason character varying(255)
);


--
-- Name: tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tasks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    staff_id uuid NOT NULL,
    title text NOT NULL,
    program_id uuid NOT NULL,
    category text NOT NULL,
    start_date date NOT NULL,
    due_date date NOT NULL,
    state text DEFAULT 'open'::text CONSTRAINT tasks_status_not_null NOT NULL,
    completed_at timestamp with time zone,
    details text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT tasks_category_check CHECK ((category = ANY (ARRAY['session'::text, 'planning_prep'::text, 'meeting'::text, 'accounting'::text, 'marketing'::text, 'outreach'::text, 'maintenance'::text, 'other'::text]))),
    CONSTRAINT tasks_date_order_check CHECK ((start_date <= due_date)),
    CONSTRAINT tasks_state_check CHECK ((state = ANY (ARRAY['open'::text, 'closed'::text]))),
    CONSTRAINT tasks_title_check CHECK ((length(TRIM(BOTH FROM title)) > 0))
);


--
-- Name: time_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.time_entries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    staff_id uuid NOT NULL,
    date date CONSTRAINT time_entries_work_date_not_null NOT NULL,
    cycle_id uuid NOT NULL,
    program_id uuid NOT NULL,
    category text CONSTRAINT time_entries_task_not_null NOT NULL,
    hours numeric(5,2) NOT NULL,
    note text NOT NULL,
    session_id uuid,
    task_id uuid,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT time_entries_category_check CHECK ((category = ANY (ARRAY['session'::text, 'planning_prep'::text, 'meeting'::text, 'accounting'::text, 'marketing'::text, 'outreach'::text, 'maintenance'::text, 'other'::text]))),
    CONSTRAINT time_entries_hours_check CHECK (((hours > (0)::numeric) AND (hours <= (24)::numeric))),
    CONSTRAINT time_entries_note_check CHECK ((length(TRIM(BOTH FROM note)) > 0)),
    CONSTRAINT time_entries_session_category_check CHECK (((session_id IS NULL) OR (category = 'session'::text))),
    CONSTRAINT time_entries_single_source_check CHECK ((num_nonnulls(task_id, session_id) <= 1))
);


--
-- Name: user_auth_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_auth_codes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    code character varying(6) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT valid_code CHECK (((code)::text ~ '^[0-9]{6}$'::text))
);


--
-- Name: user_credentials; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_credentials (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    email character varying(255) NOT NULL,
    status public.account_status DEFAULT 'invited'::public.account_status NOT NULL,
    password_hash character varying(255) NOT NULL,
    email_verified boolean DEFAULT false,
    last_login timestamp with time zone,
    failed_login_attempts smallint DEFAULT 0,
    locked_until timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null NOT NULL,
    CONSTRAINT user_credentials_email_check CHECK (((email)::text ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'::text)),
    CONSTRAINT user_credentials_failed_login_attempts_check CHECK ((failed_login_attempts >= 0))
);


--
-- Name: user_has_addresses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_has_addresses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    address_id uuid NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null NOT NULL
);


--
-- Name: user_has_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_has_contacts (
    user_id uuid NOT NULL,
    contact_id uuid NOT NULL,
    active boolean DEFAULT true NOT NULL,
    assigned_at timestamp with time zone DEFAULT now(),
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_password_reset_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_password_reset_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    token_hash character varying(255) CONSTRAINT user_password_reset_tokens_token_not_null NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: user_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_permissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(128) NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null NOT NULL
);


--
-- Name: user_preferences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_preferences (
    user_id uuid NOT NULL,
    preference_key character varying(120) NOT NULL,
    value jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT user_preferences_preference_key_check CHECK ((length(btrim((preference_key)::text)) > 0))
);


--
-- Name: user_program_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_program_assignments (
    user_id uuid CONSTRAINT staff_program_assignments_staff_id_not_null NOT NULL,
    program_id uuid CONSTRAINT staff_program_assignments_program_id_not_null NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT staff_program_assignments_created_at_not_null NOT NULL
);


--
-- Name: user_refresh_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_refresh_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    jti character varying(255) NOT NULL,
    token_hash character varying(255) NOT NULL,
    token_family uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    replaced_by uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: user_role_has_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_role_has_permissions (
    role_id uuid NOT NULL,
    permission_id uuid NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(64) NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null NOT NULL
);


--
-- Name: user_trusted_devices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_trusted_devices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    device_hash character varying(255) NOT NULL,
    device_name character varying(255),
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    role_id uuid NOT NULL,
    first_name character varying(120) NOT NULL,
    last_name character varying(120) NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null NOT NULL,
    CONSTRAINT users_first_name_check CHECK ((length(TRIM(BOTH FROM first_name)) > 0)),
    CONSTRAINT users_last_name_check CHECK ((length(TRIM(BOTH FROM last_name)) > 0))
);


--
-- Name: youth_profile_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.youth_profile_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    youth_id uuid NOT NULL,
    category character varying(32) NOT NULL,
    details text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null1 NOT NULL,
    CONSTRAINT youth_profile_notes_category_check CHECK (((category)::text = ANY (ARRAY[('general'::character varying)::text, ('health'::character varying)::text, ('preference'::character varying)::text]))),
    CONSTRAINT youth_profile_notes_details_check CHECK ((length(btrim(details)) > 0))
);


--
-- Name: youth_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.youth_profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    date_of_birth date,
    school_id uuid,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() CONSTRAINT base_table_created_at_not_null NOT NULL,
    CONSTRAINT youth_profiles_date_of_birth_check CHECK (((date_of_birth IS NULL) OR (date_of_birth < CURRENT_DATE)))
);


--
-- Name: schema_migrations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations ALTER COLUMN id SET DEFAULT nextval('public.schema_migrations_id_seq'::regclass);


--
-- Name: addresses addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.addresses
    ADD CONSTRAINT addresses_pkey PRIMARY KEY (id);


--
-- Name: attendance_records attendance_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance_records
    ADD CONSTRAINT attendance_records_pkey PRIMARY KEY (id);


--
-- Name: attendance_records attendance_records_session_id_youth_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance_records
    ADD CONSTRAINT attendance_records_session_id_youth_id_key UNIQUE (session_id, youth_id);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);


--
-- Name: audit_log audit_log_transaction_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_transaction_id_key UNIQUE (transaction_id);


--
-- Name: auth_log auth_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_log
    ADD CONSTRAINT auth_log_pkey PRIMARY KEY (id);


--
-- Name: program_enrollments cohort_enrollments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT cohort_enrollments_pkey PRIMARY KEY (id);


--
-- Name: program_sessions cohort_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_sessions
    ADD CONSTRAINT cohort_sessions_pkey PRIMARY KEY (id);


--
-- Name: contacts contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_pkey PRIMARY KEY (id);


--
-- Name: homepage_images homepage_images_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.homepage_images
    ADD CONSTRAINT homepage_images_pkey PRIMARY KEY (id);


--
-- Name: lead_notes lead_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_notes
    ADD CONSTRAINT lead_notes_pkey PRIMARY KEY (id);


--
-- Name: leads leads_converted_youth_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_converted_youth_id_key UNIQUE (converted_youth_id);


--
-- Name: leads leads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_pkey PRIMARY KEY (id);


--
-- Name: program_cycle_assignments program_cycle_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_cycle_assignments
    ADD CONSTRAINT program_cycle_assignments_pkey PRIMARY KEY (id);


--
-- Name: program_cycle_assignments program_cycle_assignments_program_id_cycle_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_cycle_assignments
    ADD CONSTRAINT program_cycle_assignments_program_id_cycle_id_key UNIQUE (program_id, cycle_id);


--
-- Name: program_cycles program_cycles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_cycles
    ADD CONSTRAINT program_cycles_pkey PRIMARY KEY (id);


--
-- Name: program_cycles program_cycles_title_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_cycles
    ADD CONSTRAINT program_cycles_title_key UNIQUE (title);


--
-- Name: program_enrollments program_enrollments_one_program_per_youth; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT program_enrollments_one_program_per_youth EXCLUDE USING gist (youth_id WITH =, program_id WITH <>, effective_period WITH &&);


--
-- Name: programs programs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_pkey PRIMARY KEY (id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (id);


--
-- Name: schema_migrations schema_migrations_version_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_version_key UNIQUE (version);


--
-- Name: schools schools_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schools
    ADD CONSTRAINT schools_name_key UNIQUE (name);


--
-- Name: schools schools_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schools
    ADD CONSTRAINT schools_pkey PRIMARY KEY (id);


--
-- Name: session_attachment_has_youth session_attachment_has_youth_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_attachment_has_youth
    ADD CONSTRAINT session_attachment_has_youth_pkey PRIMARY KEY (attachment_id, youth_id);


--
-- Name: session_attachments session_attachments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_attachments
    ADD CONSTRAINT session_attachments_pkey PRIMARY KEY (id);


--
-- Name: session_attachments session_attachments_storage_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_attachments
    ADD CONSTRAINT session_attachments_storage_key_key UNIQUE (storage_key);


--
-- Name: session_note_has_youth session_note_has_youth_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_note_has_youth
    ADD CONSTRAINT session_note_has_youth_pkey PRIMARY KEY (note_id, youth_id);


--
-- Name: session_notes session_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_notes
    ADD CONSTRAINT session_notes_pkey PRIMARY KEY (id);


--
-- Name: system_revoked_tokens system_revoked_tokens_jti_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_revoked_tokens
    ADD CONSTRAINT system_revoked_tokens_jti_key UNIQUE (jti);


--
-- Name: system_revoked_tokens system_revoked_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_revoked_tokens
    ADD CONSTRAINT system_revoked_tokens_pkey PRIMARY KEY (id);


--
-- Name: tasks tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);


--
-- Name: time_entries time_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT time_entries_pkey PRIMARY KEY (id);


--
-- Name: program_enrollments uq_program_enrollments_program_cycle_youth; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT uq_program_enrollments_program_cycle_youth UNIQUE (program_id, cycle_id, youth_id);


--
-- Name: user_auth_codes user_auth_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_auth_codes
    ADD CONSTRAINT user_auth_codes_pkey PRIMARY KEY (id);


--
-- Name: user_credentials user_credentials_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT user_credentials_email_key UNIQUE (email);


--
-- Name: user_credentials user_credentials_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT user_credentials_pkey PRIMARY KEY (id);


--
-- Name: user_credentials user_credentials_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT user_credentials_user_id_key UNIQUE (user_id);


--
-- Name: user_has_addresses user_has_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_has_addresses
    ADD CONSTRAINT user_has_addresses_pkey PRIMARY KEY (id);


--
-- Name: user_has_addresses user_has_addresses_user_id_address_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_has_addresses
    ADD CONSTRAINT user_has_addresses_user_id_address_id_key UNIQUE (user_id, address_id);


--
-- Name: user_has_contacts user_has_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_has_contacts
    ADD CONSTRAINT user_has_contacts_pkey PRIMARY KEY (user_id, contact_id);


--
-- Name: user_password_reset_tokens user_password_reset_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_password_reset_tokens
    ADD CONSTRAINT user_password_reset_tokens_pkey PRIMARY KEY (id);


--
-- Name: user_password_reset_tokens user_password_reset_tokens_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_password_reset_tokens
    ADD CONSTRAINT user_password_reset_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: user_permissions user_permissions_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT user_permissions_name_key UNIQUE (name);


--
-- Name: user_permissions user_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT user_permissions_pkey PRIMARY KEY (id);


--
-- Name: user_preferences user_preferences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_preferences
    ADD CONSTRAINT user_preferences_pkey PRIMARY KEY (user_id, preference_key);


--
-- Name: user_program_assignments user_program_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_program_assignments
    ADD CONSTRAINT user_program_assignments_pkey PRIMARY KEY (user_id, program_id);


--
-- Name: user_refresh_tokens user_refresh_tokens_jti_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_refresh_tokens
    ADD CONSTRAINT user_refresh_tokens_jti_key UNIQUE (jti);


--
-- Name: user_refresh_tokens user_refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_refresh_tokens
    ADD CONSTRAINT user_refresh_tokens_pkey PRIMARY KEY (id);


--
-- Name: user_role_has_permissions user_role_has_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_role_has_permissions
    ADD CONSTRAINT user_role_has_permissions_pkey PRIMARY KEY (role_id, permission_id);


--
-- Name: user_roles user_roles_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_name_key UNIQUE (name);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);


--
-- Name: user_trusted_devices user_trusted_devices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_trusted_devices
    ADD CONSTRAINT user_trusted_devices_pkey PRIMARY KEY (id);


--
-- Name: user_trusted_devices user_trusted_devices_user_id_device_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_trusted_devices
    ADD CONSTRAINT user_trusted_devices_user_id_device_hash_key UNIQUE (user_id, device_hash);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: youth_profile_notes youth_profile_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.youth_profile_notes
    ADD CONSTRAINT youth_profile_notes_pkey PRIMARY KEY (id);


--
-- Name: youth_profiles youth_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.youth_profiles
    ADD CONSTRAINT youth_profiles_pkey PRIMARY KEY (id);


--
-- Name: youth_profiles youth_profiles_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.youth_profiles
    ADD CONSTRAINT youth_profiles_user_id_key UNIQUE (user_id);


--
-- Name: idx_attendance_records_session_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attendance_records_session_id ON public.attendance_records USING btree (session_id);


--
-- Name: idx_attendance_records_youth_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attendance_records_youth_id ON public.attendance_records USING btree (youth_id);


--
-- Name: idx_audit_log_changes; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_log_changes ON public.audit_log USING gin (changes jsonb_path_ops);


--
-- Name: idx_audit_log_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_log_created_at ON public.audit_log USING btree (created_at DESC);


--
-- Name: idx_audit_log_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_log_created_by ON public.audit_log USING btree (created_by);


--
-- Name: idx_auth_log_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_auth_log_created_at ON public.auth_log USING btree (created_at DESC);


--
-- Name: idx_auth_log_event; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_auth_log_event ON public.auth_log USING btree (event);


--
-- Name: idx_auth_log_ip_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_auth_log_ip_hash ON public.auth_log USING btree (ip_hash);


--
-- Name: idx_auth_log_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_auth_log_user_id ON public.auth_log USING btree (user_id);


--
-- Name: idx_cohort_enrollments_youth_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cohort_enrollments_youth_id ON public.program_enrollments USING btree (youth_id);


--
-- Name: idx_contacts_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_contacts_type ON public.contacts USING btree (type);


--
-- Name: idx_homepage_images_display_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_homepage_images_display_order ON public.homepage_images USING btree (display_order, created_at);


--
-- Name: idx_lead_notes_lead_id_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lead_notes_lead_id_created_at ON public.lead_notes USING btree (lead_id, created_at DESC);


--
-- Name: idx_leads_converted_youth_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leads_converted_youth_id ON public.leads USING btree (converted_youth_id);


--
-- Name: idx_leads_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leads_created_at ON public.leads USING btree (created_at DESC);


--
-- Name: idx_leads_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leads_created_by ON public.leads USING btree (created_by);


--
-- Name: idx_leads_origin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leads_origin ON public.leads USING btree (origin);


--
-- Name: idx_leads_origin_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leads_origin_created_at ON public.leads USING btree (origin, created_at DESC);


--
-- Name: idx_leads_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_leads_status ON public.leads USING btree (status);


--
-- Name: idx_program_cycle_assignments_cycle; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_program_cycle_assignments_cycle ON public.program_cycle_assignments USING btree (cycle_id);


--
-- Name: idx_program_cycles_dates; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_program_cycles_dates ON public.program_cycles USING btree (starts_on, ends_on);


--
-- Name: idx_program_enrollments_program_cycle; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_program_enrollments_program_cycle ON public.program_enrollments USING btree (program_id, cycle_id);


--
-- Name: idx_program_sessions_date_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_program_sessions_date_time ON public.program_sessions USING btree (date, start_time);


--
-- Name: idx_program_sessions_program_cycle; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_program_sessions_program_cycle ON public.program_sessions USING btree (program_id, cycle_id);


--
-- Name: idx_schema_migrations_applied_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schema_migrations_applied_at ON public.schema_migrations USING btree (applied_at DESC);


--
-- Name: idx_schema_migrations_version; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schema_migrations_version ON public.schema_migrations USING btree (version);


--
-- Name: idx_schools_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schools_name ON public.schools USING btree (name);


--
-- Name: idx_session_attachment_has_youth_youth_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_attachment_has_youth_youth_id ON public.session_attachment_has_youth USING btree (youth_id);


--
-- Name: idx_session_attachments_session_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_attachments_session_id ON public.session_attachments USING btree (session_id, created_at DESC);


--
-- Name: idx_session_note_has_youth_youth_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_note_has_youth_youth_id ON public.session_note_has_youth USING btree (youth_id);


--
-- Name: idx_session_notes_session_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_session_notes_session_id ON public.session_notes USING btree (session_id);


--
-- Name: idx_system_revoked_tokens_expires; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_system_revoked_tokens_expires ON public.system_revoked_tokens USING btree (expires_at);


--
-- Name: idx_system_revoked_tokens_jti; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_system_revoked_tokens_jti ON public.system_revoked_tokens USING btree (jti);


--
-- Name: idx_system_revoked_tokens_token_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_system_revoked_tokens_token_hash ON public.system_revoked_tokens USING btree (token_hash);


--
-- Name: idx_system_revoked_tokens_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_system_revoked_tokens_user_id ON public.system_revoked_tokens USING btree (user_id);


--
-- Name: idx_tasks_category_state; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_category_state ON public.tasks USING btree (category, state);


--
-- Name: idx_tasks_date_range; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_date_range ON public.tasks USING btree (start_date, due_date);


--
-- Name: idx_tasks_program; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_program ON public.tasks USING btree (program_id) WHERE (program_id IS NOT NULL);


--
-- Name: idx_tasks_staff; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_staff ON public.tasks USING btree (staff_id, start_date, due_date);


--
-- Name: idx_time_entries_category_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_time_entries_category_date ON public.time_entries USING btree (category, date);


--
-- Name: idx_time_entries_cycle_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_time_entries_cycle_date ON public.time_entries USING btree (cycle_id, date);


--
-- Name: idx_time_entries_program_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_time_entries_program_date ON public.time_entries USING btree (program_id, date);


--
-- Name: idx_time_entries_session_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_time_entries_session_id ON public.time_entries USING btree (session_id) WHERE (session_id IS NOT NULL);


--
-- Name: idx_time_entries_staff_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_time_entries_staff_date ON public.time_entries USING btree (staff_id, date);


--
-- Name: idx_time_entries_task_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_time_entries_task_id ON public.time_entries USING btree (task_id) WHERE (task_id IS NOT NULL);


--
-- Name: idx_urhp_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_urhp_created_by ON public.user_role_has_permissions USING btree (created_by);


--
-- Name: idx_user_auth_codes_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_auth_codes_code ON public.user_auth_codes USING btree (code);


--
-- Name: idx_user_auth_codes_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_auth_codes_user_id ON public.user_auth_codes USING btree (user_id);


--
-- Name: idx_user_credentials_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_credentials_email ON public.user_credentials USING btree (email);


--
-- Name: idx_user_credentials_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_credentials_status ON public.user_credentials USING btree (status);


--
-- Name: idx_user_credentials_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_credentials_user_id ON public.user_credentials USING btree (user_id);


--
-- Name: idx_user_has_addresses_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_has_addresses_active ON public.user_has_addresses USING btree (active);


--
-- Name: idx_user_has_addresses_address_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_has_addresses_address_id ON public.user_has_addresses USING btree (address_id);


--
-- Name: idx_user_has_addresses_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_has_addresses_user_id ON public.user_has_addresses USING btree (user_id);


--
-- Name: idx_user_has_contacts_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_has_contacts_active ON public.user_has_contacts USING btree (active);


--
-- Name: idx_user_password_reset_token_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_password_reset_token_hash ON public.user_password_reset_tokens USING btree (token_hash);


--
-- Name: idx_user_password_reset_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_password_reset_user ON public.user_password_reset_tokens USING btree (user_id);


--
-- Name: idx_user_permissions_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_permissions_created_by ON public.user_permissions USING btree (created_by);


--
-- Name: idx_user_program_assignments_program_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_program_assignments_program_id ON public.user_program_assignments USING btree (program_id);


--
-- Name: idx_user_refresh_tokens_expires; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_refresh_tokens_expires ON public.user_refresh_tokens USING btree (expires_at);


--
-- Name: idx_user_refresh_tokens_family; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_refresh_tokens_family ON public.user_refresh_tokens USING btree (token_family);


--
-- Name: idx_user_refresh_tokens_jti; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_refresh_tokens_jti ON public.user_refresh_tokens USING btree (jti);


--
-- Name: idx_user_refresh_tokens_token_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_refresh_tokens_token_hash ON public.user_refresh_tokens USING btree (token_hash);


--
-- Name: idx_user_refresh_tokens_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_refresh_tokens_user_id ON public.user_refresh_tokens USING btree (user_id);


--
-- Name: idx_user_role_has_permissions_permission_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_role_has_permissions_permission_id ON public.user_role_has_permissions USING btree (permission_id);


--
-- Name: idx_user_role_has_permissions_role_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_role_has_permissions_role_id ON public.user_role_has_permissions USING btree (role_id);


--
-- Name: idx_user_roles_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_roles_created_by ON public.user_roles USING btree (created_by);


--
-- Name: idx_user_trusted_devices_expires; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_trusted_devices_expires ON public.user_trusted_devices USING btree (expires_at);


--
-- Name: idx_user_trusted_devices_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_trusted_devices_hash ON public.user_trusted_devices USING btree (device_hash);


--
-- Name: idx_user_trusted_devices_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_trusted_devices_user_id ON public.user_trusted_devices USING btree (user_id);


--
-- Name: idx_users_role_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_role_id ON public.users USING btree (role_id);


--
-- Name: idx_youth_profile_notes_youth_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_youth_profile_notes_youth_id ON public.youth_profile_notes USING btree (youth_id, created_at DESC);


--
-- Name: idx_youth_profiles_school_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_youth_profiles_school_id ON public.youth_profiles USING btree (school_id);


--
-- Name: idx_youth_profiles_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_youth_profiles_user_id ON public.youth_profiles USING btree (user_id);


--
-- Name: programs_title_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX programs_title_key ON public.programs USING btree (lower((title)::text));


--
-- Name: uq_program_sessions_program_cycle_title_start; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_program_sessions_program_cycle_title_start ON public.program_sessions USING btree (program_id, cycle_id, title, date, start_time) NULLS NOT DISTINCT;


--
-- Name: addresses audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.addresses FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: attendance_records audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.attendance_records FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: contacts audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: homepage_images audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.homepage_images FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: lead_notes audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.lead_notes FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: leads audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: program_cycle_assignments audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.program_cycle_assignments FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: program_cycles audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.program_cycles FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: program_enrollments audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.program_enrollments FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: program_sessions audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.program_sessions FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: programs audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.programs FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: schools audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.schools FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: session_attachment_has_youth audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.session_attachment_has_youth FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: session_attachments audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.session_attachments FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: session_note_has_youth audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.session_note_has_youth FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: session_notes audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.session_notes FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: tasks audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: time_entries audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.time_entries FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: user_credentials audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.user_credentials FOR EACH ROW EXECUTE FUNCTION public.record_audit_change('password_hash', 'last_login', 'failed_login_attempts', 'locked_until');


--
-- Name: user_has_addresses audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.user_has_addresses FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: user_has_contacts audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.user_has_contacts FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: user_permissions audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.user_permissions FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: user_program_assignments audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.user_program_assignments FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: user_role_has_permissions audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.user_role_has_permissions FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: user_roles audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: users audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: youth_profile_notes audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.youth_profile_notes FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: youth_profiles audit_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.youth_profiles FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();


--
-- Name: addresses audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.addresses FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: attendance_records audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.attendance_records FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: contacts audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: homepage_images audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.homepage_images FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: lead_notes audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.lead_notes FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: leads audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: program_cycle_assignments audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.program_cycle_assignments FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: program_cycles audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.program_cycles FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: program_enrollments audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.program_enrollments FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: program_sessions audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.program_sessions FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: programs audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.programs FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: schools audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.schools FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: session_attachment_has_youth audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.session_attachment_has_youth FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: session_attachments audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.session_attachments FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: session_note_has_youth audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.session_note_has_youth FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: session_notes audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.session_notes FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: tasks audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: time_entries audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.time_entries FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: user_credentials audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.user_credentials FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns('password_hash', 'last_login', 'failed_login_attempts', 'locked_until');


--
-- Name: user_has_addresses audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.user_has_addresses FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: user_has_contacts audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.user_has_contacts FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: user_permissions audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.user_permissions FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: user_program_assignments audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.user_program_assignments FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: user_role_has_permissions audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.user_role_has_permissions FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: user_roles audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: users audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: youth_profile_notes audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.youth_profile_notes FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: youth_profiles audit_stamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.youth_profiles FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();


--
-- Name: program_cycles cycle_dates_refresh_enrollments; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER cycle_dates_refresh_enrollments AFTER UPDATE OF starts_on, ends_on ON public.program_cycles FOR EACH ROW WHEN (((old.starts_on IS DISTINCT FROM new.starts_on) OR (old.ends_on IS DISTINCT FROM new.ends_on))) EXECUTE FUNCTION public.refresh_enrollment_effective_periods();


--
-- Name: program_cycles program_cycle_dates_contain_sessions; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER program_cycle_dates_contain_sessions BEFORE UPDATE OF starts_on, ends_on ON public.program_cycles FOR EACH ROW EXECUTE FUNCTION public.enforce_cycle_dates_contain_sessions();


--
-- Name: program_enrollments program_enrollment_effective_period; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER program_enrollment_effective_period BEFORE INSERT OR UPDATE ON public.program_enrollments FOR EACH ROW EXECUTE FUNCTION public.set_enrollment_effective_period();


--
-- Name: programs program_mode_refreshes_enrollments; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER program_mode_refreshes_enrollments AFTER UPDATE OF enrollment_required ON public.programs FOR EACH ROW WHEN ((old.enrollment_required IS DISTINCT FROM new.enrollment_required)) EXECUTE FUNCTION public.refresh_enrollment_effective_periods();


--
-- Name: program_sessions program_sessions_within_cycle_dates; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER program_sessions_within_cycle_dates BEFORE INSERT OR UPDATE OF program_id, cycle_id, date ON public.program_sessions FOR EACH ROW EXECUTE FUNCTION public.enforce_session_within_cycle_dates();


--
-- Name: session_attachment_has_youth session_attachment_has_youth_in_roster; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER session_attachment_has_youth_in_roster BEFORE INSERT OR UPDATE OF attachment_id, youth_id ON public.session_attachment_has_youth FOR EACH ROW EXECUTE FUNCTION public.enforce_session_attachment_has_youth_in_roster();


--
-- Name: session_note_has_youth session_note_has_youth_in_roster; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER session_note_has_youth_in_roster BEFORE INSERT OR UPDATE OF note_id, youth_id ON public.session_note_has_youth FOR EACH ROW EXECUTE FUNCTION public.enforce_session_note_has_youth_in_roster();


--
-- Name: attendance_records attendance_records_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance_records
    ADD CONSTRAINT attendance_records_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.program_sessions(id) ON DELETE RESTRICT;


--
-- Name: attendance_records attendance_records_youth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance_records
    ADD CONSTRAINT attendance_records_youth_id_fkey FOREIGN KEY (youth_id) REFERENCES public.youth_profiles(user_id) ON DELETE RESTRICT;


--
-- Name: program_enrollments cohort_enrollments_youth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT cohort_enrollments_youth_id_fkey FOREIGN KEY (youth_id) REFERENCES public.youth_profiles(user_id) ON DELETE RESTRICT;


--
-- Name: addresses fk_addresses_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.addresses
    ADD CONSTRAINT fk_addresses_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: attendance_records fk_attendance_records_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance_records
    ADD CONSTRAINT fk_attendance_records_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: program_enrollments fk_cohort_enrollments_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT fk_cohort_enrollments_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: program_sessions fk_cohort_sessions_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_sessions
    ADD CONSTRAINT fk_cohort_sessions_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: contacts fk_contacts_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT fk_contacts_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: user_credentials fk_creds_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT fk_creds_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: lead_notes fk_lead_notes_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_notes
    ADD CONSTRAINT fk_lead_notes_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: program_cycles fk_program_cycles_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_cycles
    ADD CONSTRAINT fk_program_cycles_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: program_enrollments fk_program_enrollments_assignment; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_enrollments
    ADD CONSTRAINT fk_program_enrollments_assignment FOREIGN KEY (program_id, cycle_id) REFERENCES public.program_cycle_assignments(program_id, cycle_id) ON DELETE RESTRICT;


--
-- Name: program_sessions fk_program_sessions_assignment; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_sessions
    ADD CONSTRAINT fk_program_sessions_assignment FOREIGN KEY (program_id, cycle_id) REFERENCES public.program_cycle_assignments(program_id, cycle_id) ON DELETE RESTRICT;


--
-- Name: schools fk_schools_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schools
    ADD CONSTRAINT fk_schools_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: session_attachment_has_youth fk_session_attachment_has_youth_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_attachment_has_youth
    ADD CONSTRAINT fk_session_attachment_has_youth_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: session_attachments fk_session_attachments_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_attachments
    ADD CONSTRAINT fk_session_attachments_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: session_note_has_youth fk_session_note_has_youth_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_note_has_youth
    ADD CONSTRAINT fk_session_note_has_youth_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: session_notes fk_session_notes_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_notes
    ADD CONSTRAINT fk_session_notes_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: system_revoked_tokens fk_system_revoked_tokens_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_revoked_tokens
    ADD CONSTRAINT fk_system_revoked_tokens_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: tasks fk_tasks_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT fk_tasks_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: time_entries fk_time_entries_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT fk_time_entries_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: time_entries fk_time_entries_cycle; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT fk_time_entries_cycle FOREIGN KEY (cycle_id) REFERENCES public.program_cycles(id) ON DELETE RESTRICT;


--
-- Name: time_entries fk_time_entries_program_cycle; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT fk_time_entries_program_cycle FOREIGN KEY (program_id, cycle_id) REFERENCES public.program_cycle_assignments(program_id, cycle_id) ON DELETE RESTRICT;


--
-- Name: user_has_addresses fk_uha_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_has_addresses
    ADD CONSTRAINT fk_uha_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: user_has_contacts fk_uhc_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_has_contacts
    ADD CONSTRAINT fk_uhc_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: user_role_has_permissions fk_urhp_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_role_has_permissions
    ADD CONSTRAINT fk_urhp_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: user_credentials fk_user_credentials_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_credentials
    ADD CONSTRAINT fk_user_credentials_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_password_reset_tokens fk_user_password_reset_tokens_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_password_reset_tokens
    ADD CONSTRAINT fk_user_password_reset_tokens_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_permissions fk_user_permissions_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT fk_user_permissions_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: user_program_assignments fk_user_program_assignments_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_program_assignments
    ADD CONSTRAINT fk_user_program_assignments_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: user_roles fk_user_roles_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT fk_user_roles_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: users fk_users_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT fk_users_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: youth_profiles fk_youth_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.youth_profiles
    ADD CONSTRAINT fk_youth_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: youth_profile_notes fk_youth_profile_notes_created_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.youth_profile_notes
    ADD CONSTRAINT fk_youth_profile_notes_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: youth_profiles fk_youth_profiles_school; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.youth_profiles
    ADD CONSTRAINT fk_youth_profiles_school FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE RESTRICT;


--
-- Name: youth_profiles fk_youth_profiles_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.youth_profiles
    ADD CONSTRAINT fk_youth_profiles_user FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: lead_notes lead_notes_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_notes
    ADD CONSTRAINT lead_notes_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE RESTRICT;


--
-- Name: leads leads_converted_youth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_converted_youth_id_fkey FOREIGN KEY (converted_youth_id) REFERENCES public.youth_profiles(user_id) ON DELETE SET NULL;


--
-- Name: program_cycle_assignments program_cycle_assignments_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_cycle_assignments
    ADD CONSTRAINT program_cycle_assignments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: program_cycle_assignments program_cycle_assignments_cycle_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_cycle_assignments
    ADD CONSTRAINT program_cycle_assignments_cycle_id_fkey FOREIGN KEY (cycle_id) REFERENCES public.program_cycles(id) ON DELETE RESTRICT;


--
-- Name: program_cycle_assignments program_cycle_assignments_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.program_cycle_assignments
    ADD CONSTRAINT program_cycle_assignments_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE RESTRICT;


--
-- Name: programs programs_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: session_attachment_has_youth session_attachment_has_youth_attachment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_attachment_has_youth
    ADD CONSTRAINT session_attachment_has_youth_attachment_id_fkey FOREIGN KEY (attachment_id) REFERENCES public.session_attachments(id) ON DELETE CASCADE;


--
-- Name: session_attachment_has_youth session_attachment_has_youth_youth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_attachment_has_youth
    ADD CONSTRAINT session_attachment_has_youth_youth_id_fkey FOREIGN KEY (youth_id) REFERENCES public.youth_profiles(user_id) ON DELETE RESTRICT;


--
-- Name: session_attachments session_attachments_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_attachments
    ADD CONSTRAINT session_attachments_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.program_sessions(id) ON DELETE RESTRICT;


--
-- Name: session_note_has_youth session_note_youth_note_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_note_has_youth
    ADD CONSTRAINT session_note_youth_note_id_fkey FOREIGN KEY (note_id) REFERENCES public.session_notes(id) ON DELETE CASCADE;


--
-- Name: session_note_has_youth session_note_youth_youth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_note_has_youth
    ADD CONSTRAINT session_note_youth_youth_id_fkey FOREIGN KEY (youth_id) REFERENCES public.youth_profiles(user_id) ON DELETE RESTRICT;


--
-- Name: session_notes session_notes_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session_notes
    ADD CONSTRAINT session_notes_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.program_sessions(id) ON DELETE RESTRICT;


--
-- Name: user_program_assignments staff_program_assignments_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_program_assignments
    ADD CONSTRAINT staff_program_assignments_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE CASCADE;


--
-- Name: user_program_assignments staff_program_assignments_staff_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_program_assignments
    ADD CONSTRAINT staff_program_assignments_staff_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: tasks tasks_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE RESTRICT;


--
-- Name: tasks tasks_staff_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: time_entries time_entries_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT time_entries_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE RESTRICT;


--
-- Name: time_entries time_entries_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT time_entries_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.program_sessions(id) ON DELETE RESTRICT;


--
-- Name: time_entries time_entries_staff_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT time_entries_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: time_entries time_entries_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.time_entries
    ADD CONSTRAINT time_entries_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE RESTRICT;


--
-- Name: user_auth_codes user_auth_codes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_auth_codes
    ADD CONSTRAINT user_auth_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_has_addresses user_has_addresses_address_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_has_addresses
    ADD CONSTRAINT user_has_addresses_address_id_fkey FOREIGN KEY (address_id) REFERENCES public.addresses(id) ON DELETE CASCADE;


--
-- Name: user_has_addresses user_has_addresses_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_has_addresses
    ADD CONSTRAINT user_has_addresses_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_has_contacts user_has_contacts_contact_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_has_contacts
    ADD CONSTRAINT user_has_contacts_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES public.contacts(id) ON DELETE CASCADE;


--
-- Name: user_has_contacts user_has_contacts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_has_contacts
    ADD CONSTRAINT user_has_contacts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_preferences user_preferences_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_preferences
    ADD CONSTRAINT user_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_refresh_tokens user_refresh_tokens_replaced_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_refresh_tokens
    ADD CONSTRAINT user_refresh_tokens_replaced_by_fkey FOREIGN KEY (replaced_by) REFERENCES public.user_refresh_tokens(id) ON DELETE SET NULL;


--
-- Name: user_refresh_tokens user_refresh_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_refresh_tokens
    ADD CONSTRAINT user_refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_role_has_permissions user_role_has_permissions_permission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_role_has_permissions
    ADD CONSTRAINT user_role_has_permissions_permission_id_fkey FOREIGN KEY (permission_id) REFERENCES public.user_permissions(id) ON DELETE CASCADE;


--
-- Name: user_role_has_permissions user_role_has_permissions_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_role_has_permissions
    ADD CONSTRAINT user_role_has_permissions_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.user_roles(id) ON DELETE CASCADE;


--
-- Name: user_trusted_devices user_trusted_devices_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_trusted_devices
    ADD CONSTRAINT user_trusted_devices_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: users users_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.user_roles(id);


--
-- Name: youth_profile_notes youth_profile_notes_youth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.youth_profile_notes
    ADD CONSTRAINT youth_profile_notes_youth_id_fkey FOREIGN KEY (youth_id) REFERENCES public.youth_profiles(user_id) ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--

\unrestrict eECIOKag5oTaIiRXJiUzllVax8RqktpGLQRo0wrwcQmc22DaqP6cCQPRP8whTXT

