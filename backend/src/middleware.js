import { query } from './db.js';
import { HttpError, asyncRoute } from './errors.js';
import { ALL_PERMISSIONS, hasAnyPermission, hasPermission } from './permissions.js';
import { parseBearer } from './security.js';

export const authenticate = asyncRoute(async (req, _res, next) => {
  const claims = parseBearer(req.get('authorization'));
  const userId = Number(claims.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new HttpError(401, 'Sesi telah berakhir. Silakan masuk kembali.', 'TOKEN_INVALID');
  }
  const users = await query(
    `SELECT id, nim, name, email, phone, division, role, status, avatar_url, created_at, auth_version,
       is_superadmin, role_preset, permissions
     FROM users WHERE id = ? AND deleted_at IS NULL`,
    [userId],
  );
  const user = users[0];
  if (!user || user.status !== 'active') throw new HttpError(401, 'Akun tidak aktif atau tidak ditemukan.', 'ACCOUNT_INACTIVE');
  if (Number(user.auth_version) !== Number(claims.ver || 0)) throw new HttpError(401, 'Sesi telah dicabut. Silakan masuk kembali.', 'TOKEN_REVOKED');
  req.user = user;
  next();
});

export function requirePermission(permission) {
  return (req, _res, next) => {
    if (!hasPermission(req.user, permission)) {
      return next(new HttpError(403, 'Anda tidak memiliki hak akses untuk fitur ini.', 'FORBIDDEN'));
    }
    return next();
  };
}

export function requireAnyPermission(permissions) {
  return (req, _res, next) => {
    if (!hasAnyPermission(req.user, permissions)) {
      return next(new HttpError(403, 'Anda tidak memiliki hak akses untuk fitur ini.', 'FORBIDDEN'));
    }
    return next();
  };
}

export function requireAdmin(req, _res, next) {
  if (!hasAnyPermission(req.user, ALL_PERMISSIONS)) {
    return next(new HttpError(403, 'Akses hanya untuk pengurus atau Koordinator Lab.', 'FORBIDDEN'));
  }
  next();
}
