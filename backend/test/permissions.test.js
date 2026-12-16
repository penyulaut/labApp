import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_PERMISSIONS,
  getEffectivePermissions,
  hasAnyPermission,
  hasPermission,
  isSuperAdmin,
  resolveRolePresetPayload,
} from '../src/permissions.js';

test('isSuperAdmin detects explicit flag and ADMIN_EMAIL env match', () => {
  assert.equal(isSuperAdmin({ is_superadmin: true, email: 'other@lab.id' }), true);
  const prev = process.env.ADMIN_EMAIL;
  process.env.ADMIN_EMAIL = 'admin@lab.id';
  try {
    assert.equal(isSuperAdmin({ is_superadmin: false, email: 'ADMIN@lab.id' }), true);
    assert.equal(isSuperAdmin({ is_superadmin: false, email: 'akademia@lab.id' }), false);
  } finally {
    if (prev === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prev;
  }
});

test('getEffectivePermissions respects superadmin, custom permissions, and legacy admin', () => {
  assert.deepEqual(
    getEffectivePermissions({ is_superadmin: true, role: 'admin', permissions: [] }),
    ALL_PERMISSIONS,
  );
  assert.deepEqual(
    getEffectivePermissions({ role: 'aslab', role_preset: 'akademia', permissions: ['manage_schedules'] }),
    ['manage_schedules'],
  );
  assert.deepEqual(
    getEffectivePermissions({ role: 'admin', permissions: [] }),
    ALL_PERMISSIONS,
  );
  assert.deepEqual(
    getEffectivePermissions({ role: 'aslab', role_preset: 'aslab', permissions: [] }),
    [],
  );
});

test('hasPermission and hasAnyPermission evaluate accurately', () => {
  const akademia = {
    role: 'aslab',
    role_preset: 'akademia',
    permissions: ['manage_schedules', 'manage_approvals', 'manage_utilities', 'manage_settings'],
  };
  assert.equal(hasPermission(akademia, 'manage_schedules'), true);
  assert.equal(hasPermission(akademia, 'manage_utilities'), true);
  assert.equal(hasPermission(akademia, 'view_utility_responses'), false);
  assert.equal(hasPermission(akademia, 'manage_accounts'), false);
  assert.equal(hasAnyPermission(akademia, ['manage_accounts', 'manage_schedules']), true);
  assert.equal(hasAnyPermission(akademia, ['manage_accounts', 'manage_roles']), false);
});

test('resolveRolePresetPayload resolves presets and custom permissions correctly', () => {
  assert.equal(ALL_PERMISSIONS.includes('view_utility_responses'), true);
  for (const fullPreset of ['ketua', 'wakil', 'afo']) {
    const resolved = resolveRolePresetPayload({ rolePreset: fullPreset });
    assert.equal(resolved.rolePreset, fullPreset);
    assert.equal(resolved.role, 'admin');
    assert.deepEqual(resolved.permissions, ALL_PERMISSIONS);
  }

  assert.deepEqual(resolveRolePresetPayload({ rolePreset: 'akademia' }), {
    rolePreset: 'akademia',
    permissions: ['manage_schedules', 'manage_approvals', 'manage_utilities', 'manage_settings'],
    role: 'aslab',
  });

  assert.deepEqual(
    resolveRolePresetPayload({
      rolePreset: 'custom',
      permissions: ['view_utility_responses', 'manage_accounts', 'view_utility_responses'],
    }),
    {
      rolePreset: 'custom',
      permissions: ['view_utility_responses', 'manage_accounts'],
      role: 'aslab',
    },
  );

  assert.deepEqual(resolveRolePresetPayload({ rolePreset: 'custom', permissions: [] }), {
    rolePreset: 'aslab',
    permissions: [],
    role: 'aslab',
  });

  assert.deepEqual(resolveRolePresetPayload({ role: 'admin' }), {
    rolePreset: 'ketua',
    permissions: ALL_PERMISSIONS,
    role: 'admin',
  });
});
