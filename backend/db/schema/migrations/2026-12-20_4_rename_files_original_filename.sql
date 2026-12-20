ALTER TABLE public.files RENAME COLUMN original_filename TO filename;
ALTER TABLE public.files RENAME CONSTRAINT files_original_filename_check TO files_filename_check;
