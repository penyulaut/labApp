import 'dotenv/config';
import { pool } from '../src/db.js';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const directory = dirname(fileURLToPath(import.meta.url));
const sql = await readFile(resolve(directory, '../migrations/001_init.sql'), 'utf8');

try {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL belum dikonfigurasi.');
  await pool.query(sql);
  console.log('PostgreSQL migration 001_init.sql applied.');
} finally {
  await pool.end();
}
