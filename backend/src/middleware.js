import { query } from './db.js';
import { HttpError, asyncRoute } from './errors.js';
import { parseBearer } from './security.js';

export const authenticate = asyncRoute(async (req, _res, next) => {
  const claims = parseBearer(req.get('authorization'));
  const userId = Number(claims.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new HttpError(401, 'Sesi telah berakhir. Silakan masuk kembali.', 'TOKEN_INVALID');
  }
  const users = await query(
    `SELECT id, nim, name, email, phone, division, role, status, avatar_url, created_at, auth_version
     FROM users WHERE id = ? AND deleted_at IS NULL`,
    [userId],
  );
  const user = users[0];
  if (!user || user.status !== 'active') throw new HttpError(401, 'Akun tidak aktif atau tidak ditemukan.', 'ACCOUNT_INACTIVE');
  if (Number(user.auth_version) !== Number(claims.ver || 0)) throw new HttpError(401, 'Sesi telah dicabut. Silakan masuk kembali.', 'TOKEN_REVOKED');
  req.user = user;
  next();
});

export function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') return next(new HttpError(403, 'Akses hanya untuk Koordinator Lab.', 'FORBIDDEN'));
  next();
}
