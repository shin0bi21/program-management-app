-- Restate the fresh-install seed against the renamed programs.type column.

-- Seed required application records from tables that also hold business data.
INSERT INTO public.programs (title, type, enrollment_required, timezone)
VALUES ('Operations', 'internal', NULL, NULL)
ON CONFLICT (title) DO NOTHING;
