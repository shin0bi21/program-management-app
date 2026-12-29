-- Hours and Tasks now require a program assignment, so existing staff keep access to internal programs.
INSERT INTO public.user_program_assignments (user_id, program_id)
SELECT account.id, program.id
FROM public.users account
JOIN public.user_roles role ON role.id = account.role_id
CROSS JOIN public.programs program
WHERE role.name IN ('staff', 'project_manager')
  AND program.type = 'internal'
ON CONFLICT (user_id, program_id) DO NOTHING;
