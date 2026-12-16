export const ALL_PERMISSIONS = [
  'manage_schedules',
  'manage_accounts',
  'manage_announcements',
  'manage_approvals',
  'manage_utilities',
  'view_utility_responses',
  'manage_settings',
  'manage_roles',
];

const PERMISSION_SET = new Set(ALL_PERMISSIONS);

export const ROLE_PRESETS = {
  aslab: [],
  ketua: [...ALL_PERMISSIONS],
  wakil: [...ALL_PERMISSIONS],
  afo: [...ALL_PERMISSIONS],
  akademia: [
    'manage_schedules',
    'manage_approvals',
    'manage_utilities',
    'manage_settings',
  ],
};

const VALID_ASSIGNABLE_PRESETS = new Set([
  'aslab',
  'ketua',
  'wakil',
  'afo',
  'akademia',
  'custom',
]);

export function isSuperAdmin(user) {
  if (!user) return false;
  if (Boolean(user.is_superadmin) || Boolean(user.isSuperAdmin)) return true;
  const envAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!envAdminEmail) return false;
  return String(user.email || '').trim().toLowerCase() === envAdminEmail;
}

export function getEffectivePermissions(user) {
  if (!user) return [];
  if (isSuperAdmin(user)) {
    return [...ALL_PERMISSIONS];
  }
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    const seen = new Set();
    const list = [];
    for (const perm of user.permissions) {
      if (PERMISSION_SET.has(perm) && !seen.has(perm)) {
        seen.add(perm);
        list.push(perm);
      }
    }
    if (list.length > 0) return list;
  }
  const preset = user.role_preset ?? user.rolePreset;
  if (user.role === 'admin' && (!preset || preset === 'aslab')) {
    return [...ALL_PERMISSIONS];
  }
  return [];
}

export function hasPermission(user, permission) {
  return getEffectivePermissions(user).includes(permission);
}

export function hasAnyPermission(user, permissions) {
  const effective = getEffectivePermissions(user);
  return permissions.some((perm) => effective.includes(perm));
}

export function resolveRolePresetPayload({ rolePreset, permissions, role } = {}) {
  if (!rolePreset && role) {
    if (role === 'admin') {
      return {
        rolePreset: 'ketua',
        permissions: [...ALL_PERMISSIONS],
        role: 'admin',
      };
    }
    if (role === 'aslab') {
      return {
        rolePreset: 'aslab',
        permissions: [],
        role: 'aslab',
      };
    }
    throw new Error(`Invalid legacy role: ${String(role)}`);
  }

  if (!VALID_ASSIGNABLE_PRESETS.has(rolePreset)) {
    throw new Error(`Invalid rolePreset: ${String(rolePreset)}`);
  }

  if (rolePreset !== 'custom') {
    const presetPerms = [...ROLE_PRESETS[rolePreset]];
    return {
      rolePreset,
      permissions: presetPerms,
      role: presetPerms.length === ALL_PERMISSIONS.length ? 'admin' : 'aslab',
    };
  }

  const inputPerms = Array.isArray(permissions) ? permissions : [];
  const seen = new Set();
  const validPerms = [];
  for (const perm of inputPerms) {
    if (!PERMISSION_SET.has(perm)) {
      throw new Error(`Unknown permission: ${String(perm)}`);
    }
    if (!seen.has(perm)) {
      seen.add(perm);
      validPerms.push(perm);
    }
  }

  if (validPerms.length === 0) {
    return {
      rolePreset: 'aslab',
      permissions: [],
      role: 'aslab',
    };
  }

  return {
    rolePreset: 'custom',
    permissions: validPerms,
    role: validPerms.length === ALL_PERMISSIONS.length ? 'admin' : 'aslab',
  };
}
