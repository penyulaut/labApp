import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const directory = dirname(fileURLToPath(import.meta.url));
const migrationsDir = resolve(directory, '../migrations');

try {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL belum dikonfigurasi.');
  const files = (await readdir(migrationsDir))
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  for (const file of files) {
    const sql = await readFile(resolve(migrationsDir, file), 'utf8');
    await pool.query(sql);
    console.log(`PostgreSQL migration ${file} applied.`);
  }
} finally {
  await pool.end();
}
