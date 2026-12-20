-- Add users.photo_file_id referencing public.files while keeping created_by and created_at last.
ALTER TABLE public.users DISABLE TRIGGER audit_stamp;
ALTER TABLE public.users DISABLE TRIGGER audit_change;

ALTER TABLE public.users
    ADD COLUMN photo_file_id uuid,
    ADD CONSTRAINT fk_users_photo_file FOREIGN KEY (photo_file_id) REFERENCES public.files(id) ON DELETE SET NULL;

ALTER TABLE public.users RENAME COLUMN created_by TO _old_created_by;
ALTER TABLE public.users RENAME COLUMN created_at TO _old_created_at;
ALTER TABLE public.users ADD COLUMN created_by uuid;
ALTER TABLE public.users ADD COLUMN created_at timestamp with time zone DEFAULT now() NOT NULL;
UPDATE public.users SET created_by = _old_created_by, created_at = _old_created_at;
ALTER TABLE public.users
    DROP CONSTRAINT fk_users_created_by,
    DROP COLUMN _old_created_by,
    DROP COLUMN _old_created_at,
    ADD CONSTRAINT fk_users_created_by FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.users ENABLE TRIGGER audit_stamp;
ALTER TABLE public.users ENABLE TRIGGER audit_change;
