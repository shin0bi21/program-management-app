INSERT INTO public.program_categories (id, name, display_order)
VALUES
  ('session', 'Session', 1),
  ('planning_prep', 'Planning / Prep', 2),
  ('meeting', 'Meeting', 3),
  ('accounting', 'Accounting', 4),
  ('marketing', 'Marketing', 5),
  ('outreach', 'Outreach', 6),
  ('maintenance', 'Maintenance', 7),
  ('purchasing', 'Purchasing', 8),
  ('other', 'Other', 9)
ON CONFLICT (id) DO NOTHING;

-- Youth programs default to session and planning/prep; internal/admin programs get all categories.
INSERT INTO public.program_has_categories (program_id, category_id)
SELECT p.id, c.id
FROM public.programs p
CROSS JOIN public.program_categories c
WHERE p.type = 'youth'
  AND c.id IN ('session', 'planning_prep')
ON CONFLICT (program_id, category_id) DO NOTHING;

INSERT INTO public.program_has_categories (program_id, category_id)
SELECT p.id, c.id
FROM public.programs p
CROSS JOIN public.program_categories c
WHERE p.type = 'internal'
ON CONFLICT (program_id, category_id) DO NOTHING;

-- Preserve any existing (program_id, category) combinations already stored in tasks or time_entries.
INSERT INTO public.program_has_categories (program_id, category_id)
SELECT DISTINCT program_id, category
FROM public.tasks
ON CONFLICT (program_id, category_id) DO NOTHING;

INSERT INTO public.program_has_categories (program_id, category_id)
SELECT DISTINCT program_id, category
FROM public.time_entries
ON CONFLICT (program_id, category_id) DO NOTHING;
