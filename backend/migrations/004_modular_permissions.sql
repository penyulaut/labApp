ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_superadmin BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS role_preset VARCHAR(32) NOT NULL DEFAULT 'aslab',
  ADD COLUMN IF NOT EXISTS permissions TEXT[] NOT NULL DEFAULT '{}'::text[];

UPDATE users
SET permissions = ARRAY[
      'manage_schedules',
      'manage_accounts',
      'manage_announcements',
      'manage_approvals',
      'manage_utilities',
      'manage_settings',
      'manage_roles'
    ]::text[],
    role_preset = CASE
      WHEN is_superadmin THEN 'superadmin'
      WHEN role_preset IN ('ketua', 'wakil', 'afo', 'akademia', 'custom') THEN role_preset
      ELSE 'ketua'
    END
WHERE role = 'admin'
  AND deleted_at IS NULL
  AND cardinality(permissions) = 0;

WITH target_superadmin AS (
  SELECT id
  FROM users
  WHERE role = 'admin'
    AND status = 'active'
    AND deleted_at IS NULL
  ORDER BY CASE WHEN LOWER(email) LIKE 'admin@%' THEN 0 ELSE 1 END, id ASC
  LIMIT 1
)
UPDATE users
SET is_superadmin = TRUE,
    role_preset = 'superadmin',
    permissions = ARRAY[
      'manage_schedules',
      'manage_accounts',
      'manage_announcements',
      'manage_approvals',
      'manage_utilities',
      'manage_settings',
      'manage_roles'
    ]::text[]
WHERE id IN (SELECT id FROM target_superadmin)
  AND NOT EXISTS (
    SELECT 1 FROM users WHERE is_superadmin = TRUE AND deleted_at IS NULL
  );
