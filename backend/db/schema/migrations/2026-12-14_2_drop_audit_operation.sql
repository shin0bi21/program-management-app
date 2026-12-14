-- The audit keeps which tables changed and how, without an operation name. The data service marks its
-- transactions with app.audit_writes instead, which the triggers still require for top-level writes.
ALTER TABLE public.audit_log DROP COLUMN operation;

-- The context loses its operation output, so the function is recreated rather than replaced.
DROP FUNCTION public.audit_context();

-- Reads the transaction's audit context. The data service sets the user and app.audit_writes; the first audited
-- write generates the transaction ID. Top-level writes without app.audit_writes are rejected; writes made by
-- foreign-key actions and other triggers inherit their parent's context, if any.
CREATE FUNCTION public.audit_context(OUT transaction_id uuid, OUT user_id uuid)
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

-- Appends one { table, old, new } row change to its transaction's audit row; unchanged updates are not recorded.
CREATE OR REPLACE FUNCTION public.record_audit_change() RETURNS trigger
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
