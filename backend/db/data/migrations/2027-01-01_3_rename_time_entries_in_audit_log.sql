-- Past saves keep the table name they were recorded with, so rename it there too or they drop out of each entry's history.
UPDATE audit_log
SET changes = (
  SELECT json_agg(
    CASE WHEN entry.change->>'table' = 'time_entries'
      THEN json_build_object('table', 'hours', 'old', entry.change->'old', 'new', entry.change->'new')
      ELSE entry.change
    END ORDER BY entry.position
  )
  FROM json_array_elements(changes) WITH ORDINALITY AS entry(change, position)
)
WHERE changes::jsonb @> '[{"table": "time_entries"}]';
