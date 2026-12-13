import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool, query } from '../src/db.js';

const required = ['ADMIN_NIM', 'ADMIN_NAME', 'ADMIN_EMAIL', 'ADMIN_PHONE', 'ADMIN_PASSWORD'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Set these environment variables before creating the first admin: ${missing.join(', ')}`);
  process.exitCode = 1;
} else {
  try {
    const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
    await query(
      `INSERT INTO users (nim, name, email, password_hash, phone, division, role, status)
       VALUES (?, ?, ?, ?, ?, 'Koordinator', 'admin', 'active') RETURNING id`,
      [process.env.ADMIN_NIM, process.env.ADMIN_NAME, process.env.ADMIN_EMAIL.toLowerCase(), passwordHash, process.env.ADMIN_PHONE],
    );
    console.log('Initial administrator account created.');
  } catch (error) {
    console.error('Unable to create administrator:', error.code || error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
