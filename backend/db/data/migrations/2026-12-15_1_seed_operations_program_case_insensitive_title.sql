-- Restate the fresh-install seed for the case-insensitive program title index.

-- Seed required application records from tables that also hold business data.
INSERT INTO public.programs (title, type, enrollment_required)
VALUES ('Operations', 'internal', NULL)
ON CONFLICT ((lower(title))) DO NOTHING;
