-- Restate the fresh-install seed without the removed programs.timezone column.

-- Seed required application records from tables that also hold business data.
INSERT INTO public.programs (title, type, enrollment_required)
VALUES ('Operations', 'internal', NULL)
ON CONFLICT (title) DO NOTHING;
