-- Reading a program's enrollments gets its own permission instead of borrowing the Programs and Youth ones.
INSERT INTO public.user_permissions (name)
VALUES ('read:enrollments')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.user_role_has_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM public.user_roles role
CROSS JOIN public.user_permissions permission
WHERE role.name IN ('admin', 'project_manager', 'staff')
  AND permission.name = 'read:enrollments'
ON CONFLICT (role_id, permission_id) DO NOTHING;
