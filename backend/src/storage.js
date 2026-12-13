import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { HttpError } from './errors.js';

const uploadRoot = resolve(process.env.UPLOAD_ROOT || './private_uploads');
const maxBytes = 500 * 1024;
const allowedTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

export async function savePhoto(file, area) {
  if (!file?.buffer || file.size > maxBytes) {
    throw new HttpError(400, 'Foto wajib diunggah dan ukurannya harus di bawah 500 KB.', 'INVALID_UPLOAD');
  }
  const detected = await fileTypeFromBuffer(file.buffer);
  const extension = detected && allowedTypes.get(detected.mime);
  if (!extension) throw new HttpError(400, 'Format foto harus JPEG, PNG, atau WebP.', 'INVALID_IMAGE');

  const now = new Date();
  const folder = join(area, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'));
  const filename = `${randomUUID()}.${extension}`;
  const targetDirectory = resolve(uploadRoot, folder);
  const storagePath = join(folder, filename);
  await mkdir(targetDirectory, { recursive: true, mode: 0o700 });
  await writeFile(join(targetDirectory, filename), file.buffer, { flag: 'wx', mode: 0o600 });
  return storagePath;
}

export async function readPrivatePhoto(storagePath) {
  if (!storagePath || isAbsolute(storagePath)) {
    throw new HttpError(404, 'Foto tidak ditemukan.', 'MEDIA_NOT_FOUND');
  }
  const target = resolve(uploadRoot, storagePath);
  const relativePath = relative(uploadRoot, target);
  if (!relativePath || relativePath.startsWith(`..${sep}`) || relativePath === '..') {
    throw new HttpError(404, 'Foto tidak ditemukan.', 'MEDIA_NOT_FOUND');
  }
  try {
    return await readFile(target);
  } catch (error) {
    if (error.code === 'ENOENT') throw new HttpError(404, 'Foto tidak ditemukan.', 'MEDIA_NOT_FOUND');
    throw error;
  }
}

export async function removePrivatePhoto(storagePath) {
  if (!storagePath) return;
  const target = resolve(uploadRoot, storagePath);
  const relativePath = relative(uploadRoot, target);
  if (!relativePath || relativePath.startsWith(`..${sep}`) || relativePath === '..') return;
  try {
    await unlink(target);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
