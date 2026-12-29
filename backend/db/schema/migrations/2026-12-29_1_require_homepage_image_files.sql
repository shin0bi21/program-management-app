-- Every homepage photo is an uploaded file; none point into the repository anymore.
ALTER TABLE public.homepage_images DROP CONSTRAINT homepage_images_check;
ALTER TABLE public.homepage_images DROP COLUMN public_path;
ALTER TABLE public.homepage_images ALTER COLUMN file_id SET NOT NULL;
