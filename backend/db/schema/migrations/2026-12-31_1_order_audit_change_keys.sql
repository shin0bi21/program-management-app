-- Show each audited change as table, old, new. jsonb sorts its keys, so the column becomes json, which keeps them as written.
DROP INDEX idx_audit_log_changes;

-- Leaves an entry as it is unless it has exactly these three keys.
CREATE FUNCTION pg_temp.order_change_keys(changes jsonb) RETURNS json
  LANGUAGE sql
  AS $$
  SELECT COALESCE(json_agg(
    CASE WHEN change ?& ARRAY['table', 'old', 'new'] AND change - ARRAY['table', 'old', 'new'] = '{}'
      THEN json_build_object('table', change->'table', 'old', change->'old', 'new', change->'new')
      ELSE change::json
    END ORDER BY position
  ), '[]')
  FROM jsonb_array_elements(changes) WITH ORDINALITY AS entry(change, position)
$$;

ALTER TABLE audit_log ALTER COLUMN changes TYPE json USING pg_temp.order_change_keys(changes);

DROP FUNCTION pg_temp.order_change_keys(jsonb);

CREATE INDEX idx_audit_log_changes ON audit_log USING gin ((changes::jsonb) jsonb_path_ops);

CREATE OR REPLACE FUNCTION record_audit_change() RETURNS trigger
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
  VALUES (context.transaction_id, json_build_array(json_build_object(
    'table', TG_TABLE_NAME,
    'old', old_values,
    'new', new_values
  )), context.user_id)
  -- Appends to the transaction's earlier changes; || would need jsonb, which sorts the keys.
  ON CONFLICT (transaction_id) DO UPDATE SET changes = array_to_json(
    ARRAY(SELECT json_array_elements(audit_log.changes)) || ARRAY(SELECT json_array_elements(EXCLUDED.changes))
  );
  RETURN NULL;
END;
$$;
