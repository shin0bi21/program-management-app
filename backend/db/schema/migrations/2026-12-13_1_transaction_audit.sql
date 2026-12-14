-- Move the per-row history aside so the per-transaction audit log can take its name; the old rows are converted
-- below. Free the index names the new table reuses.
ALTER TABLE public.audit_log RENAME TO audit_log_rows;
ALTER TABLE public.audit_log_rows RENAME CONSTRAINT audit_log_pkey TO audit_log_rows_pkey;
DROP INDEX public.idx_audit_log_created_at;

-- One audit row per database transaction, holding its row changes in write order. Rows are never updated after
-- commit, so only the creator columns follow the business columns. created_by keeps no foreign key: the audit
-- keeps the acting user's ID after that user is deleted.
CREATE TABLE public.audit_log (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  operation text NOT NULL,
  transaction_id uuid NOT NULL UNIQUE,
  changes jsonb NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX idx_audit_log_created_at ON public.audit_log USING btree (created_at DESC);
CREATE INDEX idx_audit_log_created_by ON public.audit_log USING btree (created_by);
CREATE INDEX idx_audit_log_changes ON public.audit_log USING gin (changes jsonb_path_ops);

-- Touch program_cycles.title rather than updated_at to preserve repeatable-read cycle conflict checks before
-- dropping updated_by and updated_at across all data tables.
CREATE OR REPLACE FUNCTION public.set_enrollment_effective_period() RETURNS trigger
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

-- Data tables keep only immutable creation columns (created_by, created_at); all subsequent edits live in audit_log.
DO $$
DECLARE
  target text;
BEGIN
  FOR target IN
    SELECT DISTINCT c.table_name
    FROM information_schema.columns c
    INNER JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public'
      AND t.table_type = 'BASE TABLE'
      AND c.column_name IN ('updated_by', 'updated_at')
    ORDER BY c.table_name
  LOOP
    EXECUTE format(
      'ALTER TABLE public.%I DROP COLUMN IF EXISTS updated_by, DROP COLUMN IF EXISTS updated_at',
      target
    );
  END LOOP;
END;
$$;

-- UI preferences belong to their user_id and get no audit triggers, so nothing would stamp a creator.
ALTER TABLE public.user_preferences DROP COLUMN created_by;

-- Reads the transaction's audit context. The data service sets the user and operation; the first audited
-- write generates the transaction ID. Top-level writes without an operation are rejected; writes made by
-- foreign-key actions and other triggers inherit their parent's context, if any.
CREATE FUNCTION public.audit_context(OUT transaction_id uuid, OUT user_id uuid, OUT operation text)
  LANGUAGE plpgsql
  SET search_path TO 'public', 'pg_temp'
  AS $$
BEGIN
  user_id := NULLIF(current_setting('app.audit_user_id', true), '')::uuid;
  operation := NULLIF(current_setting('app.audit_operation', true), '');
  IF operation IS NULL THEN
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

-- Business values of a row: creation audit columns and the table's excluded columns removed.
CREATE FUNCTION public.audit_row_values(row_data jsonb, excluded text[]) RETURNS jsonb
  LANGUAGE sql IMMUTABLE
  AS $$
  SELECT row_data - ARRAY['created_by', 'created_at'] - COALESCE(excluded, '{}'::text[])
$$;

-- Stamps created_by and created_at on insert and preserves them on update. Writes without a user (public
-- intake, migrations, scripts, test fixtures) and writes made by foreign-key actions keep supplied values.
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

-- Appends one { table, old, new } row change to its transaction's audit row; unchanged updates are not recorded.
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

  INSERT INTO audit_log (operation, transaction_id, changes, created_by)
  VALUES (context.operation, context.transaction_id, jsonb_build_array(jsonb_build_object(
    'table', TG_TABLE_NAME,
    'old', old_values,
    'new', new_values
  )), context.user_id)
  ON CONFLICT (transaction_id) DO UPDATE SET changes = audit_log.changes || EXCLUDED.changes;
  RETURN NULL;
END;
$$;

-- Attaches the audit triggers to a data table; pass secret or high-churn columns to keep them out of the audit.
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

-- Audit every data table except UI preferences. Credentials keep their password hash and login bookkeeping out of the audit.
SELECT public.enable_audit(format('public.%I', c.table_name)::regclass)
FROM information_schema.columns c
INNER JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
WHERE c.table_schema = 'public'
  AND t.table_type = 'BASE TABLE'
  AND c.column_name = 'created_by'
  AND c.table_name NOT IN ('audit_log', 'base_table', 'user_credentials', 'user_preferences');

SELECT public.enable_audit(
  'public.user_credentials',
  ARRAY['password_hash', 'last_login', 'failed_login_attempts', 'locked_until']
);

-- Move per-row audit history into per-transaction rows, then retire the old table.
INSERT INTO public.audit_log (operation, transaction_id, changes, created_by, created_at)
SELECT
  'legacy',
  log.transaction_id,
  jsonb_agg(jsonb_build_object(
    'table', log.table_name,
    'old', CASE
      WHEN jsonb_typeof(log.old_data) = 'object' AND NOT (log.old_data ? 'id')
        THEN jsonb_build_object('id', log.record_id) || log.old_data
      ELSE log.old_data
    END,
    'new', CASE
      WHEN jsonb_typeof(log.new_data) = 'object' AND NOT (log.new_data ? 'id')
        THEN jsonb_build_object('id', log.record_id) || log.new_data
      ELSE log.new_data
    END
  ) ORDER BY log.created_at, log.id),
  (array_agg(log.user_id ORDER BY log.created_at, log.id))[1],
  min(log.created_at)
FROM public.audit_log_rows log
GROUP BY log.transaction_id;

DROP TABLE public.audit_log_rows;
