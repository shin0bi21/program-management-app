-- Audit history shows a record's earlier values, so only administrators can read it.
INSERT INTO public.user_permissions (name)
VALUES ('read:audit')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.user_role_has_permissions (role_id, permission_id)
SELECT role.id, permission.id
FROM public.user_roles role
CROSS JOIN public.user_permissions permission
WHERE role.name = 'admin'
  AND permission.name = 'read:audit'
ON CONFLICT (role_id, permission_id) DO NOTHING;
