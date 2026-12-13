import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { HttpError } from './errors.js';

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
export const createOpaqueToken = () => randomBytes(48).toString('base64url');

export function signAccessToken(user) {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET must be configured with at least 32 characters.');
  }
  return jwt.sign({ sub: String(user.id), role: user.role, ver: Number(user.auth_version || 0) }, secret, {
    expiresIn: `${Number(process.env.ACCESS_TOKEN_MINUTES || 15)}m`,
    issuer: 'labassist-api',
    audience: 'labassist-app',
  });
}

export function verifyAccessToken(token) {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET must be configured with at least 32 characters.');
  }
  return jwt.verify(token, secret, { issuer: 'labassist-api', audience: 'labassist-app' });
}

export function parseBearer(header) {
  if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'Sesi tidak valid. Silakan masuk kembali.', 'UNAUTHENTICATED');
  try {
    return verifyAccessToken(header.slice(7));
  } catch {
    throw new HttpError(401, 'Sesi telah berakhir. Silakan masuk kembali.', 'TOKEN_EXPIRED');
  }
}
