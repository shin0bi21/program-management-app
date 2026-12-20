CREATE TABLE public.staff_profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    title character varying(120),
    badge character varying(60),
    education character varying(160),
    school character varying(160),
    bio text,
    show_on_homepage boolean DEFAULT false NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT staff_profiles_pkey PRIMARY KEY (id),
    CONSTRAINT staff_profiles_user_id_key UNIQUE (user_id),
    CONSTRAINT staff_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT staff_profiles_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
    CONSTRAINT staff_profiles_display_order_check CHECK ((display_order >= 0))
);

CREATE TRIGGER audit_stamp BEFORE INSERT OR UPDATE ON public.staff_profiles FOR EACH ROW EXECUTE FUNCTION public.stamp_audit_columns();
CREATE TRIGGER audit_change AFTER INSERT OR DELETE OR UPDATE ON public.staff_profiles FOR EACH ROW EXECUTE FUNCTION public.record_audit_change();
