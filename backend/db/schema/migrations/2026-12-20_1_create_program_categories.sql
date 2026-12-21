CREATE TABLE public.program_categories (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  display_order smallint NOT NULL,
  LIKE base_table INCLUDING ALL,
  FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT program_categories_id_check CHECK (length(TRIM(BOTH FROM id)) > 0),
  CONSTRAINT program_categories_name_check CHECK (length(TRIM(BOTH FROM name)) > 0),
  CONSTRAINT program_categories_display_order_check CHECK (display_order >= 0)
);

SELECT enable_audit('public.program_categories');

CREATE TABLE public.program_has_categories (
  program_id uuid NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  category_id text NOT NULL REFERENCES public.program_categories(id) ON DELETE RESTRICT,
  LIKE base_table INCLUDING ALL,
  PRIMARY KEY (program_id, category_id),
  FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX idx_program_has_categories_category_id
  ON public.program_has_categories(category_id);

SELECT enable_audit('public.program_has_categories');
