import type { PermissionKey, RolePreset, User } from '@/api/types';

export const ALL_PERMISSIONS: PermissionKey[] = [
  'manage_schedules',
  'manage_accounts',
  'manage_announcements',
  'manage_approvals',
  'manage_utilities',
  'view_utility_responses',
  'manage_settings',
  'manage_roles',
];

export const PERMISSION_DEFINITIONS: {
  key: PermissionKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'manage_schedules',
    label: 'Kelola Jadwal & Piket',
    description: 'Ubah Weekly Template, hari libur, atur piket harian, dan buat jadwal mengajar.',
  },
  {
    key: 'manage_accounts',
    label: 'Kelola Akun Asisten',
    description: 'Setujui pendaftaran akun baru (ACC), tambah, edit, atau hapus akun asisten.',
  },
  {
    key: 'manage_announcements',
    label: 'Kelola Pengumuman',
    description: 'Buat, arsipkan pengumuman laboratorium, dan moderasi komentar.',
  },
  {
    key: 'manage_approvals',
    label: 'Persetujuan Izin & Tukar Jadwal',
    description: 'Setujui atau tolak pengajuan izin sakit/akademik dan tukar jadwal piket.',
  },
  {
    key: 'manage_utilities',
    label: 'Kelola Tautan Utilitas',
    description: 'Tambah, ubah, hapus, dan atur urutan tautan form pada Utilitas.',
  },
  {
    key: 'view_utility_responses',
    label: 'Lihat Link Response Utilitas',
    description: 'Lihat dan atur tautan spreadsheet/hasil response form di kolom Utilitas.',
  },
  {
    key: 'manage_settings',
    label: 'Pengaturan & Laporan',
    description: 'Ubah toleransi keterlambatan absensi dan lihat/ekspor rekap laporan.',
  },
  {
    key: 'manage_roles',
    label: 'Atur Role & Hak Akses',
    description: 'Berikan atau cabut peran/hak akses modular akun lain (kecuali Superadmin).',
  },
];

export const ROLE_PRESET_DEFINITIONS: {
  preset: Exclude<RolePreset, 'superadmin'>;
  label: string;
  summary: string;
  permissions: PermissionKey[];
}[] = [
  {
    preset: 'aslab',
    label: 'Asisten',
    summary: 'Akses standar asisten (jadwal pribadi, absensi, izin, tukar jadwal).',
    permissions: [],
  },
  {
    preset: 'ketua',
    label: 'Ketua',
    summary: 'Akses penuh seluruh manajemen laboratorium (kecuali Superadmin).',
    permissions: [...ALL_PERMISSIONS],
  },
  {
    preset: 'wakil',
    label: 'Wakil',
    summary: 'Akses penuh seluruh manajemen laboratorium (kecuali Superadmin).',
    permissions: [...ALL_PERMISSIONS],
  },
  {
    preset: 'afo',
    label: 'AFO',
    summary: 'Akses penuh seluruh manajemen laboratorium (kecuali Superadmin).',
    permissions: [...ALL_PERMISSIONS],
  },
  {
    preset: 'akademia',
    label: 'Akademia',
    summary: 'Kelola jadwal piket, persetujuan izin/tukar jadwal, tautan utilitas, dan pengaturan & laporan.',
    permissions: ['manage_schedules', 'manage_approvals', 'manage_utilities', 'manage_settings'],
  },
  {
    preset: 'custom',
    label: 'Custom',
    summary: 'Pilih hak akses satuan sesuai kebutuhan divisi/pengurus.',
    permissions: [],
  },
];

export function getUserPermissions(user: User | null | undefined): PermissionKey[] {
  if (!user) return [];
  if (user.isSuperAdmin) return [...ALL_PERMISSIONS];
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions;
  }
  if (user.role === 'admin' && (!user.rolePreset || user.rolePreset === 'aslab')) {
    return [...ALL_PERMISSIONS];
  }
  return [];
}

export function hasPermission(user: User | null | undefined, permission: PermissionKey): boolean {
  return getUserPermissions(user).includes(permission);
}

export function hasAnyAdminAccess(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.isSuperAdmin || user.role === 'admin') return true;
  return getUserPermissions(user).length > 0;
}

export function getRoleBadgeLabel(
  user: Pick<User, 'role' | 'isSuperAdmin' | 'rolePreset' | 'permissions'> | null | undefined,
): string {
  if (!user) return 'Asisten';
  if (user.isSuperAdmin || user.rolePreset === 'superadmin') return 'Superadmin';
  switch (user.rolePreset) {
    case 'ketua':
      return 'Ketua';
    case 'wakil':
      return 'Wakil';
    case 'afo':
      return 'AFO';
    case 'akademia':
      return 'Akademia';
    case 'custom':
      return 'Custom';
    default:
      return user.role === 'admin' ? 'Admin' : 'Asisten';
  }
}

export function getPermissionShortLabel(permission: PermissionKey): string {
  switch (permission) {
    case 'manage_schedules':
      return 'Jadwal';
    case 'manage_accounts':
      return 'Akun';
    case 'manage_announcements':
      return 'Pengumuman';
    case 'manage_approvals':
      return 'Izin/Tukar';
    case 'manage_utilities':
      return 'Utilitas';
    case 'view_utility_responses':
      return 'Response Form';
    case 'manage_settings':
      return 'Pengaturan';
    case 'manage_roles':
      return 'Hak Akses';
    default:
      return permission;
  }
}
