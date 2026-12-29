-- The role is unused. Its permission grants cascade; the delete fails if any account still has it.
DELETE FROM user_roles
WHERE name = 'project_manager';
