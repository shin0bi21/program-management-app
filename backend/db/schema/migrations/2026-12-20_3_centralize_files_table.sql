CREATE TABLE public.files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    storage_key text NOT NULL,
    original_filename character varying(255) NOT NULL,
    mime_type character varying(255) NOT NULL,
    file_size bigint,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT files_pkey PRIMARY KEY (id),
    CONSTRAINT files_storage_key_key UNIQUE (storage_key),
    CONSTRAINT files_original_filename_check CHECK ((length(btrim((original_filename)::text)) > 0)),
    CONSTRAINT files_file_size_check CHECK ((file_size IS NULL OR file_size > 0)),
    CONSTRAINT files_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL
);

-- Move session attachment file metadata into public.files.
ALTER TABLE public.session_attachments ADD COLUMN file_id uuid;

WITH inserted AS (
    INSERT INTO public.files (id, storage_key, original_filename, mime_type, file_size, created_by, created_at)
    SELECT
        gen_random_uuid(),
        'sessions/' || storage_key,
        original_filename,
        mime_type,
        file_size,
        created_by,
        created_at
    FROM public.session_attachments
    RETURNING id, storage_key
)
UPDATE public.session_attachments sa
SET file_id = inserted.id
FROM inserted
WHERE inserted.storage_key = 'sessions/' || sa.storage_key;

ALTER TABLE public.session_attachments
    ALTER COLUMN file_id SET NOT NULL,
    ADD CONSTRAINT session_attachments_file_id_fkey FOREIGN KEY (file_id) REFERENCES public.files(id),
    DROP CONSTRAINT session_attachments_file_size_check,
    DROP CONSTRAINT session_attachments_original_filename_check,
    DROP COLUMN storage_key,
    DROP COLUMN original_filename,
    DROP COLUMN mime_type,
    DROP COLUMN file_size;

-- Move uploaded homepage image file references into public.files.
ALTER TABLE public.homepage_images ADD COLUMN file_id uuid;

WITH inserted AS (
    INSERT INTO public.files (id, storage_key, original_filename, mime_type, file_size, created_by, created_at)
    SELECT
        gen_random_uuid(),
        'homepage/' || storage_key,
        storage_key,
        CASE
            WHEN lower(storage_key) LIKE '%.jpg' OR lower(storage_key) LIKE '%.jpeg' THEN 'image/jpeg'
            WHEN lower(storage_key) LIKE '%.png' THEN 'image/png'
            WHEN lower(storage_key) LIKE '%.webp' THEN 'image/webp'
            ELSE 'application/octet-stream'
        END,
        NULL,
        created_by,
        created_at
    FROM public.homepage_images
    WHERE storage_key IS NOT NULL
    RETURNING id, storage_key
)
UPDATE public.homepage_images hi
SET file_id = inserted.id
FROM inserted
WHERE hi.storage_key IS NOT NULL
  AND inserted.storage_key = 'homepage/' || hi.storage_key;

ALTER TABLE public.homepage_images
    DROP CONSTRAINT homepage_images_check,
    DROP COLUMN storage_key,
    ADD CONSTRAINT homepage_images_file_id_fkey FOREIGN KEY (file_id) REFERENCES public.files(id),
    ADD CONSTRAINT homepage_images_check CHECK ((num_nonnulls(file_id, public_path) = 1));
