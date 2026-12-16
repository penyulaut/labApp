import { Router } from 'express';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { execute, inTransaction, query } from './db.js';
import { asyncRoute, HttpError } from './errors.js';
import { authenticate, requireAnyPermission, requirePermission } from './middleware.js';
import {
  ALL_PERMISSIONS,
  getEffectivePermissions,
  hasAnyPermission,
  hasPermission,
  isSuperAdmin,
  resolveRolePresetPayload,
} from './permissions.js';
import { createOpaqueToken, hashToken, signAccessToken } from './security.js';
import { readPrivatePhoto, removePrivatePhoto, savePhoto } from './storage.js';
import { broadcastEvent, consumeStreamTicket, issueStreamTicket, registerSseClient } from './realtime.js';
import { getVapidPublicKey, sendPushToUsers } from './push.js';
import { addDays, eachDateInRange, expandHolidayDates, getMonthGridRange, isWeekday, pickRotationUserId } from './rotation.js';
import {
  createAssistantSchema, dateSchema, idSchema, picketCheckOutSchema, registerSchema,
  schedulePayloadSchema, teachingCheckOutSchema, timeSchema, updateAssistantSchema,
  validateBody, validateScheduleTime,
} from './validation.js';

export const apiRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return callback(null, true);
    return callback(new HttpError(400, 'Format foto harus JPEG, PNG, atau WebP.', 'INVALID_IMAGE'));
  },
});
const scheduleTypeMap = {
  picket: { assignments: 'picket_schedule_assignments', schedules: 'picket_schedules', scheduleId: 'picket_schedule_id', attendance: 'picket_attendances' },
  teaching: { assignments: 'teaching_assignments', schedules: 'teaching_schedules', scheduleId: 'teaching_schedule_id', attendance: 'teaching_attendances' },
};
const json = (res, data, status = 200) => res.status(status).json({ data });
const avatarMediaUrl = (userId, avatarPath) => (
  avatarPath ? `/api/media/avatars/${userId}?v=${encodeURIComponent(avatarPath)}` : null
);
const userPublic = (user) => {
  const superAdmin = isSuperAdmin(user);
  const preset = superAdmin
    ? 'superadmin'
    : (user.role_preset || (user.role === 'admin' ? 'ketua' : 'aslab'));
  return {
    id: Number(user.id),
    nim: user.nim,
    name: user.name,
    email: user.email,
    phone: user.phone,
    division: user.division,
    role: user.role,
    status: user.status,
    isSuperAdmin: superAdmin,
    rolePreset: preset,
    permissions: getEffectivePermissions(user),
    avatarUrl: avatarMediaUrl(user.id, user.avatar_url),
    createdAt: user.created_at,
  };
};
const optionalUtilityUrlSchema = z.string().trim().max(1000).refine((value) => {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}, 'URL harus diawali http:// atau https://.');
const utilityFormKindSchema = z.enum(['general', 'technical_issue', 'equipment_loan']);
const mapUtilityLink = (row, includeResponseUrl = false) => ({
  id: String(row.id),
  title: row.title,
  description: row.description || '',
  url: row.url || '',
  responseUrl: includeResponseUrl ? (row.response_url || '') : null,
  formKind: row.form_kind || 'general',
  category: row.category || 'Form',
  sortOrder: Number(row.sort_order),
  isActive: Boolean(row.is_active),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});
const minLength = (length, label) => z.string().trim().min(length, `${label} minimal ${length} karakter.`);

async function createSession(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = createOpaqueToken();
  const expiresAt = new Date(Date.now() + Number(process.env.REFRESH_TOKEN_DAYS || 90) * 86400000);
  await query(
    `INSERT INTO user_tokens (user_id, token_hash, token_type, expires_at) VALUES (?, ?, 'refresh', ?)`,
    [user.id, hashToken(refreshToken), expiresAt],
  );
  return { accessToken, refreshToken, user: userPublic(user) };
}

function mapSchedule(row) {
  return {
    id: String(row.id),
    assignmentId: String(row.assignment_id),
    kind: row.kind,
    title: row.title,
    date: row.schedule_date,
    startTime: row.start_time,
    endTime: row.end_time,
    location: row.room_name,
    className: row.class_name,
    lecturer: row.lecturer_name,
    semester: row.semester,
    people: row.people || '',
    assistantIds: (row.assistant_ids || []).map(Number),
    status: row.assignment_status,
    sessionStatus: row.session_status,
    arrivalStatus: row.arrival_status,
  };
}

async function getScheduleForUser(type, scheduleId, userId) {
  const tables = scheduleTypeMap[type];
  if (!tables) throw new HttpError(400, 'Jenis jadwal tidak valid.', 'INVALID_SCHEDULE_TYPE');
  const rows = await query(
    `SELECT s.id, s.schedule_date, s.start_time, s.end_time, a.status AS assignment_status
     FROM ${tables.schedules} s
     JOIN ${tables.assignments} a ON a.${tables.scheduleId} = s.id
     WHERE s.id = ? AND a.user_id = ? AND a.status = 'scheduled' AND s.deleted_at IS NULL
     LIMIT 1`,
    [scheduleId, userId],
  );
  if (!rows[0]) throw new HttpError(404, 'Jadwal tidak ditemukan atau bukan penugasan Anda.', 'SCHEDULE_NOT_FOUND');
  return rows[0];
}

async function getTolerance(settingKey) {
  const rows = await query('SELECT setting_value FROM app_settings WHERE setting_key = ?', [settingKey]);
  return Number(rows[0]?.setting_value ?? 15);
}

async function validateCheckInWindow(schedule, settingKey) {
  const earlyWindow = await getTolerance('early_checkin_window_minutes');
  const current = await query(
    `SELECT CURRENT_TIMESTAMP AS server_now,
      FLOOR(EXTRACT(EPOCH FROM ((?::date + ?::time) - CURRENT_TIMESTAMP)) / 60)::integer AS minutes_until_start,
      FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - (?::date + ?::time))) / 60)::integer AS minutes_after_end`,
    [schedule.schedule_date, schedule.start_time, schedule.schedule_date, schedule.end_time],
  );
  if (!current[0]) throw new HttpError(503, 'Waktu server tidak tersedia.', 'SERVER_TIME_UNAVAILABLE');
  if (Number(current[0].minutes_until_start) > earlyWindow) {
    throw new HttpError(400, `Absensi baru dapat dilakukan ${earlyWindow} menit sebelum jadwal dimulai.`, 'CHECK_IN_TOO_EARLY');
  }
  if (Number(current[0].minutes_after_end) > 0) {
    throw new HttpError(400, 'Rentang waktu absensi untuk jadwal ini telah berakhir.', 'CHECK_IN_WINDOW_CLOSED');
  }
  const tolerance = await getTolerance(settingKey);
  const late = await query(
    `SELECT FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - (?::date + ?::time))) / 60)::integer > ? AS is_late`,
    [schedule.schedule_date, schedule.start_time, tolerance],
  );
  return { serverNow: current[0].server_now, arrivalStatus: late[0].is_late ? 'late' : 'on_time' };
}

async function makeScheduleQuery(userId, admin, type, filters) {
  const tables = scheduleTypeMap[type];
  const assignmentJoin = admin
    ? `JOIN ${tables.assignments} mine ON mine.${tables.scheduleId} = s.id`
    : `JOIN ${tables.assignments} mine ON mine.${tables.scheduleId} = s.id AND mine.user_id = ?`;
  const params = admin ? [] : [userId];
  let dateFilter = '';
  if (filters.startDate) {
    dateFilter += ' AND s.schedule_date >= ?';
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    dateFilter += ' AND s.schedule_date <= ?';
    params.push(filters.endDate);
  }
  const tableName = tables.schedules;
  const assignmentName = tables.assignments;
  const assignmentSchedule = tables.scheduleId;
  const titleExpr = type === 'picket' ? "'Piket Laboratorium'" : 's.course_name';
  const classExpr = type === 'picket' ? 'NULL' : 's.class_name';
  const lecturerExpr = type === 'picket' ? 'NULL' : 's.lecturer_name';
  const semesterExpr = type === 'picket' ? 'NULL' : 's.semester';
  const queryText = `
    SELECT s.id, mine.id AS assignment_id, '${type}' AS kind, ${titleExpr} AS title,
      ${classExpr} AS class_name, ${lecturerExpr} AS lecturer_name, ${semesterExpr} AS semester,
      s.schedule_date::text AS schedule_date,
      TO_CHAR(s.start_time, 'HH24:MI') AS start_time, TO_CHAR(s.end_time, 'HH24:MI') AS end_time,
      s.room_name,
      STRING_AGG(DISTINCT members.name, ', ' ORDER BY members.name) AS people,
      ${admin ? "ARRAY_AGG(DISTINCT members.id) FILTER (WHERE members.status = 'active')" : 'ARRAY[]::bigint[]'} AS assistant_ids,
      mine.status AS assignment_status, a.session_status, a.arrival_status
    FROM ${tableName} s
    ${assignmentJoin}
    JOIN ${assignmentName} all_assignments ON all_assignments.${assignmentSchedule} = s.id
    JOIN users members ON members.id = all_assignments.user_id AND members.deleted_at IS NULL
    LEFT JOIN ${tables.attendance} a ON a.${assignmentSchedule} = s.id AND a.user_id = mine.user_id
    WHERE s.deleted_at IS NULL ${dateFilter}
    GROUP BY s.id, mine.id, mine.status, a.session_status, a.arrival_status
    ORDER BY s.schedule_date, s.start_time`;
  return (await query(queryText, params)).map(mapSchedule);
}

apiRouter.get('/health', (_req, res) => json(res, { status: 'ok', timezone: 'Asia/Jakarta' }));

apiRouter.post('/auth/register', asyncRoute(async (req, res) => {
  const input = validateBody(registerSchema, req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const result = await query(
    `INSERT INTO users (nim, name, email, password_hash, phone, division, role, status)
     VALUES (?, ?, ?, ?, ?, ?, 'aslab', 'pending') RETURNING id`,
    [input.nim, input.name, input.email, passwordHash, input.phone, input.division],
  );
  broadcastEvent('users');
  json(res, { id: Number(result[0].id), status: 'pending', message: 'Pendaftaran diterima dan menunggu verifikasi admin.' }, 201);
}));

apiRouter.post('/auth/login', asyncRoute(async (req, res) => {
  const input = validateBody(z.object({
    identity: z.string().trim().min(1).max(254),
    password: z.string().min(1).max(72),
  }), req.body);
  const rows = await query(
    `SELECT id, nim, name, email, phone, division, role, status, avatar_url, password_hash, created_at, auth_version,
       is_superadmin, role_preset, permissions
     FROM users WHERE (nim = ? OR email = ?) AND deleted_at IS NULL LIMIT 1`,
    [input.identity, input.identity.toLowerCase()],
  );
  if (!rows[0] || !(await bcrypt.compare(input.password, rows[0].password_hash))) {
    throw new HttpError(401, 'NIM/email atau password tidak sesuai.', 'INVALID_CREDENTIALS');
  }
  if (rows[0].status !== 'active') {
    const message = rows[0].status === 'pending'
      ? 'Akun masih menunggu persetujuan Koordinator Lab.'
      : 'Akun sedang tidak aktif. Hubungi Koordinator Lab.';
    throw new HttpError(403, message, 'ACCOUNT_NOT_ACTIVE');
  }
  json(res, await createSession(rows[0]));
}));

apiRouter.post('/auth/refresh', asyncRoute(async (req, res) => {
  const input = validateBody(z.object({ refreshToken: z.string().min(40).max(200) }), req.body);
  const nextRefreshToken = createOpaqueToken();
  const session = await inTransaction(async (connection) => {
    const [tokens] = await connection.execute(
      `SELECT t.id AS token_id, t.user_id, u.id AS id, u.nim, u.name, u.email, u.phone, u.division,
        u.role, u.status, u.avatar_url, u.created_at, u.auth_version,
        u.is_superadmin, u.role_preset, u.permissions
       FROM user_tokens t JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = ? AND t.token_type = 'refresh' AND t.revoked_at IS NULL
         AND t.expires_at > NOW() AND u.status = 'active' AND u.deleted_at IS NULL
       FOR UPDATE`,
      [hashToken(input.refreshToken)],
    );
    if (!tokens[0]) throw new HttpError(401, 'Sesi telah berakhir. Silakan masuk kembali.', 'REFRESH_TOKEN_INVALID');
    await connection.execute(`UPDATE user_tokens SET revoked_at = NOW() WHERE id = ?`, [tokens[0].token_id]);
    const expiresAt = new Date(Date.now() + Number(process.env.REFRESH_TOKEN_DAYS || 90) * 86400000);
    await connection.execute(
      `INSERT INTO user_tokens (user_id, token_hash, token_type, expires_at) VALUES (?, ?, 'refresh', ?)`,
      [tokens[0].user_id, hashToken(nextRefreshToken), expiresAt],
    );
    return { accessToken: signAccessToken(tokens[0]), refreshToken: nextRefreshToken, user: userPublic(tokens[0]) };
  });
  json(res, session);
}));

apiRouter.post('/auth/logout', authenticate, asyncRoute(async (req, res) => {
  const input = validateBody(z.object({ refreshToken: z.string().min(40).max(200) }), req.body);
  await query(
    `UPDATE user_tokens SET revoked_at = NOW()
     WHERE user_id = ? AND token_hash = ? AND token_type = 'refresh' AND revoked_at IS NULL`,
    [req.user.id, hashToken(input.refreshToken)],
  );
  json(res, { message: 'Anda telah keluar.' });
}));

apiRouter.post('/auth/forgot-password', asyncRoute(async (req, res) => {
  const { email } = validateBody(z.object({ email: z.string().trim().email().transform((value) => value.toLowerCase()) }), req.body);
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
    throw new HttpError(503, 'Layanan email belum dikonfigurasi oleh administrator.', 'EMAIL_NOT_CONFIGURED');
  }
  const users = await query(`SELECT id, name, email FROM users WHERE email = ? AND status = 'active' AND deleted_at IS NULL`, [email]);
  if (users[0]) {
    const token = createOpaqueToken();
    const minutes = Number(process.env.PASSWORD_RESET_MINUTES || 15);
    await inTransaction(async (connection) => {
      await connection.execute(
        `UPDATE user_tokens SET revoked_at = NOW() WHERE user_id = ? AND token_type = 'password_reset' AND revoked_at IS NULL`,
        [users[0].id],
      );
      await connection.execute(
        `INSERT INTO user_tokens (user_id, token_hash, token_type, expires_at)
         VALUES (?, ?, 'password_reset', CURRENT_TIMESTAMP + (? * INTERVAL '1 minute'))`,
        [users[0].id, hashToken(token), minutes],
      );
    });
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    });
    try {
      await transport.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: users[0].email,
        subject: 'Reset password LabAssist',
        text: `Halo ${users[0].name}, gunakan kode reset berikut dalam ${minutes} menit: ${token}`,
      });
    } catch (error) {
      console.error('Password reset email delivery failed:', error.message);
      throw new HttpError(503, 'Email reset gagal dikirim. Coba lagi nanti.', 'EMAIL_DELIVERY_FAILED');
    }
  }
  json(res, { message: 'Jika alamat email terdaftar, instruksi reset password akan dikirim.' }, 202);
}));

apiRouter.post('/auth/reset-password', asyncRoute(async (req, res) => {
  const input = validateBody(z.object({
    token: z.string().min(40).max(200),
    password: z.string().min(8).max(72),
  }), req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const changed = await inTransaction(async (connection) => {
    const [tokens] = await connection.execute(
      `SELECT id, user_id FROM user_tokens WHERE token_hash = ? AND token_type = 'password_reset'
       AND revoked_at IS NULL AND expires_at > NOW() FOR UPDATE`,
      [hashToken(input.token)],
    );
    if (!tokens[0]) throw new HttpError(400, 'Kode reset tidak valid atau sudah kedaluwarsa.', 'RESET_TOKEN_INVALID');
    await connection.execute(    `UPDATE users SET password_hash = ?, auth_version = auth_version + 1 WHERE id = ?`, [passwordHash, tokens[0].user_id]);
    await connection.execute(`UPDATE user_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL`, [tokens[0].user_id]);
    return true;
  });
  json(res, { changed });
}));

apiRouter.get('/events', (req, res, next) => {
  const userId = consumeStreamTicket(typeof req.query.ticket === 'string' ? req.query.ticket : '');
  if (!userId) return next(new HttpError(401, 'Tiket stream tidak valid atau kedaluwarsa.', 'UNAUTHENTICATED'));
  registerSseClient(req, res);
});

apiRouter.use(authenticate);

apiRouter.post('/events/ticket', (req, res) => {
  json(res, { ticket: issueStreamTicket(req.user.id) });
});

apiRouter.get('/me', asyncRoute(async (req, res) => json(res, userPublic(req.user))));

apiRouter.post('/me/avatar', upload.single('photo'), asyncRoute(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Foto profil wajib dipilih.', 'PHOTO_REQUIRED');
  const previousRows = await query(`SELECT avatar_url FROM users WHERE id = ?`, [req.user.id]);
  const previousPath = previousRows[0]?.avatar_url || null;
  const photoPath = await savePhoto(req.file, 'avatars');
  try {
    const updatedRows = await query(
      `UPDATE users SET avatar_url = ? WHERE id = ?
       RETURNING id, nim, name, email, phone, division, role, status, avatar_url, created_at, is_superadmin, role_preset, permissions`,
      [photoPath, req.user.id],
    );
    if (previousPath && previousPath !== photoPath) {
      await removePrivatePhoto(previousPath).catch(() => {});
    }
    broadcastEvent('users');
    json(res, userPublic(updatedRows[0]));
  } catch (error) {
    await removePrivatePhoto(photoPath).catch(() => {});
    throw error;
  }
}));

apiRouter.delete('/me/avatar', asyncRoute(async (req, res) => {
  const previousRows = await query(`SELECT avatar_url FROM users WHERE id = ?`, [req.user.id]);
  const previousPath = previousRows[0]?.avatar_url || null;
  const updatedRows = await query(
    `UPDATE users SET avatar_url = NULL WHERE id = ?
     RETURNING id, nim, name, email, phone, division, role, status, avatar_url, created_at, is_superadmin, role_preset, permissions`,
    [req.user.id],
  );
  if (previousPath) {
    await removePrivatePhoto(previousPath).catch(() => {});
  }
  broadcastEvent('users');
  json(res, userPublic(updatedRows[0]));
}));

apiRouter.patch('/me/password', asyncRoute(async (req, res) => {
  const input = validateBody(z.object({
    currentPassword: z.string().min(1).max(72),
    newPassword: z.string().min(8).max(72),
  }), req.body);
  const rows = await query(`SELECT password_hash FROM users WHERE id = ?`, [req.user.id]);
  if (!rows[0] || !(await bcrypt.compare(input.currentPassword, rows[0].password_hash))) {
    throw new HttpError(400, 'Password saat ini tidak sesuai.', 'CURRENT_PASSWORD_INVALID');
  }
  await query(`UPDATE users SET password_hash = ?, auth_version = auth_version + 1 WHERE id = ?`, [await bcrypt.hash(input.newPassword, 12), req.user.id]);
  await query(`UPDATE user_tokens SET revoked_at = NOW() WHERE user_id = ? AND token_type = 'refresh' AND revoked_at IS NULL`, [req.user.id]);
  json(res, { message: 'Password berhasil diubah. Silakan masuk kembali.' });
}));

apiRouter.get('/dashboard', asyncRoute(async (req, res) => {
  const todayRows = await query(`SELECT CURRENT_DATE::text AS today`);
  const today = todayRows[0].today;
  await inTransaction((connection) => syncRotationSchedules(
    connection,
    today,
    addDays(today, 31),
    { todayStr: today },
  ));
  const canViewResponses = hasPermission(req.user, 'view_utility_responses');
  const [picket, teaching, announcements, picketRosterRows, utilities] = await Promise.all([
    makeScheduleQuery(req.user.id, false, 'picket', { startDate: '2000-01-01', endDate: '2099-12-31' }),
    makeScheduleQuery(req.user.id, false, 'teaching', { startDate: '2000-01-01', endDate: '2099-12-31' }),
    query(`SELECT a.id, a.title, a.content, a.created_at, u.id AS author_id, u.name AS author_name, u.role AS author_role, u.avatar_url AS author_avatar_url,
        (SELECT COUNT(*)::integer FROM announcement_comments c WHERE c.announcement_id = a.id AND c.deleted_at IS NULL) AS comment_count
      FROM announcements a JOIN users u ON u.id = a.created_by
      WHERE a.is_active = TRUE ORDER BY a.created_at DESC LIMIT 10`),
    query(`SELECT s.id, s.room_name,
        TO_CHAR(s.start_time, 'HH24:MI') AS start_time,
        TO_CHAR(s.end_time, 'HH24:MI') AS end_time,
        STRING_AGG(DISTINCT u.name, ', ' ORDER BY u.name) AS people
      FROM picket_schedules s
      JOIN picket_schedule_assignments a ON a.picket_schedule_id = s.id
      JOIN users u ON u.id = a.user_id AND u.deleted_at IS NULL
      WHERE s.schedule_date = CURRENT_DATE AND s.deleted_at IS NULL
        AND a.status <> 'excused'
      GROUP BY s.id, s.room_name, s.start_time, s.end_time
      ORDER BY s.start_time, s.room_name`),
    query(`SELECT id, title, description, url, response_url, form_kind, category, sort_order, is_active, created_at, updated_at
      FROM utility_links WHERE is_active = TRUE ORDER BY sort_order ASC, id ASC`),
  ]);
  const currentSchedules = [...picket, ...teaching].filter((item) => item.date === today);
  const attendanceRows = await query(
    `SELECT COUNT(*) FILTER (WHERE kind = 'teaching' AND session_status = 'completed') AS teaching_sessions,
       COUNT(*) FILTER (WHERE arrival_status = 'late') AS late_count
     FROM (SELECT 'picket' AS kind, session_status, arrival_status, check_in_time FROM picket_attendances
       WHERE user_id = ? AND check_in_time >= DATE_TRUNC('month', CURRENT_DATE)
       UNION ALL SELECT 'teaching' AS kind, session_status, arrival_status, check_in_time FROM teaching_attendances
       WHERE user_id = ? AND check_in_time >= DATE_TRUNC('month', CURRENT_DATE)) all_attendance`,
    [req.user.id, req.user.id],
  );
  const assignmentRows = await query(
    `SELECT COUNT(*) AS total_assignments,
       COUNT(*) FILTER (WHERE status = 'completed') AS completed_assignments
     FROM (
       SELECT a.status, s.schedule_date FROM picket_schedule_assignments a
       JOIN picket_schedules s ON s.id = a.picket_schedule_id
       WHERE a.user_id = ? AND s.deleted_at IS NULL
       UNION ALL
       SELECT a.status, s.schedule_date FROM teaching_assignments a
       JOIN teaching_schedules s ON s.id = a.teaching_schedule_id
       WHERE a.user_id = ? AND s.deleted_at IS NULL
     ) all_assignments
     WHERE status != 'excused' AND schedule_date >= DATE_TRUNC('month', CURRENT_DATE)::date
       AND schedule_date <= CURRENT_DATE`,
    [req.user.id, req.user.id],
  );
  const hoursRows = await query(
    `SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (check_out_time - check_in_time)) / 60), 0) AS minutes
     FROM picket_attendances
     WHERE user_id = ? AND session_status = 'completed'
       AND check_in_time >= DATE_TRUNC('month', CURRENT_DATE)`,
    [req.user.id],
  );
  const totalAssignments = Number(assignmentRows[0]?.total_assignments || 0);
  const completedAssignments = Number(assignmentRows[0]?.completed_assignments || 0);
  const attendancePercent = totalAssignments > 0
    ? Math.round((completedAssignments / totalAssignments) * 100)
    : 0;
  json(res, {
    today,
    schedules: currentSchedules,
    picketRoster: picketRosterRows.map((item) => ({
      id: String(item.id),
      location: item.room_name,
      startTime: item.start_time,
      endTime: item.end_time,
      people: item.people,
    })),
    stats: {
      picketHours: Math.round(Number(hoursRows[0]?.minutes || 0) / 60 * 10) / 10,
      teachingSessions: Number(attendanceRows[0]?.teaching_sessions || 0),
      lateCount: Number(attendanceRows[0]?.late_count || 0),
      attendancePercent,
    },
    announcements: announcements.map((item) => ({
      id: String(item.id),
      title: item.title,
      content: item.content,
      createdAt: item.created_at,
      author: item.author_name,
      role: item.author_role,
      authorAvatarUrl: avatarMediaUrl(item.author_id, item.author_avatar_url),
      commentCount: Number(item.comment_count || 0),
    })),
    utilities: utilities.map((row) => mapUtilityLink(row, canViewResponses)),
  });
}));

const WEEKDAY_LABELS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
const PICKET_SHIFT_HOURS = 9.5;
const mapStaffOption = (row) => ({
  id: Number(row.id),
  nim: row.nim,
  name: row.name,
  email: row.email,
  division: row.division,
  role: row.role,
  avatarUrl: avatarMediaUrl(row.id, row.avatar_url),
});

async function getServerDateMeta(executor = query) {
  const rows = typeof executor === 'function'
    ? await executor(`SELECT CURRENT_DATE::text AS today, TO_CHAR(CURRENT_DATE, 'YYYY-MM') AS month`)
    : (await executor.execute(`SELECT CURRENT_DATE::text AS today, TO_CHAR(CURRENT_DATE, 'YYYY-MM') AS month`))[0];
  return rows[0];
}

async function syncRotationSchedules(connection, startDate, endDate, { todayStr, forceDate = null } = {}) {
  if (endDate < startDate) return;
  const [configs] = await connection.execute(
    `SELECT room_name, start_date::text AS start_date, member_order
     FROM picket_rotation_config WHERE id = 1 FOR UPDATE`,
  );
  const config = configs[0];
  if (!config) return;

  const [activeUserRows] = await connection.execute(
    `SELECT id FROM users WHERE status = 'active' AND deleted_at IS NULL`,
  );
  const activeUserSet = new Set(activeUserRows.map((row) => Number(row.id)));
  const rawOrder = Array.isArray(config.member_order) ? config.member_order.map(Number) : [];
  const activeOrder = rawOrder.filter((id) => activeUserSet.has(id));

  const [overrideRows, holidayRows] = await Promise.all([
    connection.execute(
      `SELECT schedule_date::text AS schedule_date, user_id, room_name
       FROM picket_rotation_overrides
       WHERE schedule_date BETWEEN ? AND ?`,
      [startDate, endDate],
    ).then(([rows]) => rows),
    connection.execute(
      `SELECT id, title, start_date::text AS start_date, end_date::text AS end_date
       FROM picket_holidays
       ORDER BY start_date ASC, id ASC`,
    ).then(([rows]) => rows),
  ]);
  const overridesByDate = new Map(overrideRows.map((row) => [row.schedule_date, row]));
  const holidaySet = expandHolidayDates(holidayRows);

  const [scheduleRows] = await connection.execute(
    `SELECT s.id, s.schedule_date::text AS schedule_date, s.room_name, s.deleted_at,
       EXISTS(SELECT 1 FROM picket_attendances pa WHERE pa.picket_schedule_id = s.id) AS has_attendance,
       EXISTS(
         SELECT 1 FROM picket_schedule_assignments a
         WHERE a.picket_schedule_id = s.id AND a.status <> 'scheduled'
       ) AS has_locked_status,
       EXISTS(
         SELECT 1 FROM picket_schedule_assignments a
         JOIN leave_requests l ON l.schedule_type = 'picket' AND l.assignment_id = a.id
         WHERE a.picket_schedule_id = s.id AND l.status IN ('pending', 'approved')
       ) AS has_leave,
       EXISTS(
         SELECT 1 FROM picket_schedule_assignments a
         JOIN shift_swaps sw ON sw.schedule_type = 'picket'
           AND (sw.requester_assignment_id = a.id OR sw.substitute_assignment_id = a.id)
         WHERE a.picket_schedule_id = s.id
           AND sw.status IN ('pending_substitute', 'pending_admin', 'approved')
       ) AS has_swap
     FROM picket_schedules s
     WHERE s.schedule_date BETWEEN ? AND ?
     ORDER BY s.id ASC`,
    [startDate, endDate],
  );

  const schedulesByDate = new Map();
  for (const row of scheduleRows) {
    const list = schedulesByDate.get(row.schedule_date) || [];
    list.push(row);
    schedulesByDate.set(row.schedule_date, list);
  }

  const assignmentsByScheduleId = new Map();
  if (scheduleRows.length) {
    const placeholders = scheduleRows.map(() => '?').join(',');
    const [assignmentRows] = await connection.execute(
      `SELECT id, picket_schedule_id, user_id, status
       FROM picket_schedule_assignments
       WHERE picket_schedule_id IN (${placeholders})
       ORDER BY id ASC`,
      scheduleRows.map((row) => row.id),
    );
    for (const row of assignmentRows) {
      const sid = Number(row.picket_schedule_id);
      const list = assignmentsByScheduleId.get(sid) || [];
      list.push(row);
      assignmentsByScheduleId.set(sid, list);
    }
  }

  for (const dateStr of eachDateInRange(startDate, endDate)) {
    const isForce = forceDate === dateStr;
    if (!isForce && dateStr < todayStr) continue;

    const existingAll = schedulesByDate.get(dateStr) || [];
    const existingActive = existingAll.filter((row) => !row.deleted_at);
    const isLocked = existingActive.some(
      (row) => row.has_attendance || row.has_locked_status || row.has_leave || row.has_swap,
    );
    if (isLocked) continue;

    const override = overridesByDate.get(dateStr);
    const isHoliday = holidaySet.has(dateStr);
    if (!override && !isHoliday && !isForce && activeOrder.length === 0) continue;

    const existingAssignmentCount = existingActive.reduce(
      (sum, row) => sum + (assignmentsByScheduleId.get(Number(row.id)) || []).length,
      0,
    );
    if (!override && !isHoliday && !isForce && existingAssignmentCount > 1) continue;

    let desiredUserId = null;
    let desiredRoom = config.room_name;
    if (override) {
      desiredUserId = override.user_id && activeUserSet.has(Number(override.user_id))
        ? Number(override.user_id)
        : null;
      desiredRoom = override.room_name || config.room_name;
    } else if (isHoliday) {
      desiredUserId = null;
    } else if (activeOrder.length > 0 && isWeekday(dateStr)) {
      desiredUserId = pickRotationUserId(dateStr, activeOrder, config.start_date, holidaySet);
    }

    if (desiredUserId === null) {
      for (const row of existingActive) {
        await connection.execute(`UPDATE picket_schedules SET deleted_at = NOW() WHERE id = ?`, [row.id]);
      }
      continue;
    }

    const targetRow = existingAll.find((row) => row.room_name === desiredRoom);
    for (const row of existingActive) {
      if (!targetRow || Number(row.id) !== Number(targetRow.id)) {
        await connection.execute(`UPDATE picket_schedules SET deleted_at = NOW() WHERE id = ?`, [row.id]);
      }
    }

    if (targetRow) {
      if (targetRow.deleted_at) {
        await connection.execute(`UPDATE picket_schedules SET deleted_at = NULL WHERE id = ?`, [targetRow.id]);
      }
      const currentAssignments = assignmentsByScheduleId.get(Number(targetRow.id)) || [];
      if (
        currentAssignments.length !== 1 ||
        Number(currentAssignments[0].user_id) !== desiredUserId ||
        currentAssignments[0].status !== 'scheduled'
      ) {
        await connection.execute(`DELETE FROM picket_schedule_assignments WHERE picket_schedule_id = ?`, [targetRow.id]);
        await connection.execute(
          `INSERT INTO picket_schedule_assignments (picket_schedule_id, user_id, status) VALUES (?, ?, 'scheduled')`,
          [targetRow.id, desiredUserId],
        );
      }
    } else {
      const [, inserted] = await connection.execute(
        `INSERT INTO picket_schedules (schedule_date, start_time, end_time, room_name)
         VALUES (?, '07:30:00', '17:00:00', ?)
         ON CONFLICT (schedule_date, room_name) DO UPDATE SET deleted_at = NULL
         RETURNING id`,
        [dateStr, desiredRoom],
      );
      await connection.execute(
        `DELETE FROM picket_schedule_assignments WHERE picket_schedule_id = ?`,
        [inserted.insertId],
      );
      await connection.execute(
        `INSERT INTO picket_schedule_assignments (picket_schedule_id, user_id, status) VALUES (?, ?, 'scheduled')`,
        [inserted.insertId, desiredUserId],
      );
    }
  }
}

export async function syncRotationSchedulesForDateRange(startDate, endDate) {
  const meta = await getServerDateMeta();
  return inTransaction((connection) =>
    syncRotationSchedules(connection, startDate, endDate, { todayStr: meta.today }),
  );
}

async function buildRotationTemplatePayload() {
  const [configRows, staffRows] = await Promise.all([
    query(`SELECT room_name, start_date::text AS start_date, member_order FROM picket_rotation_config WHERE id = 1`),
    query(`SELECT id, nim, name, email, division, role, avatar_url FROM users
      WHERE status = 'active' AND deleted_at IS NULL ORDER BY name`),
  ]);
  const config = configRows[0] || { room_name: 'Lab Komputer', start_date: (await getServerDateMeta()).today, member_order: [] };
  const staffOptions = staffRows.map(mapStaffOption);
  const staffById = new Map(staffOptions.map((item) => [item.id, item]));
  const rawOrder = Array.isArray(config.member_order) ? config.member_order.map(Number) : [];
  const memberOrder = rawOrder.filter((id) => staffById.has(id));
  const members = memberOrder.map((id) => staffById.get(id));
  const previewWeek = WEEKDAY_LABELS.map((label, index) => ({
    weekdayIndex: index + 1,
    label,
    user: members.length ? members[index % members.length] : null,
  }));
  return {
    roomName: config.room_name,
    startDate: config.start_date,
    memberOrder,
    members,
    availableStaff: staffOptions,
    previewWeek,
  };
}

async function buildCalendarPayload(monthInput, currentUserId) {
  const meta = await getServerDateMeta();
  const month = monthInput || meta.month;
  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw new HttpError(400, 'Format bulan harus YYYY-MM.', 'INVALID_MONTH');
  }
  const { monthStart, monthEnd, gridStart, gridEnd } = getMonthGridRange(month);
  const todayStr = meta.today;
  const maxSyncEnd = addDays(todayStr, 90);
  const syncEnd = gridEnd > maxSyncEnd ? maxSyncEnd : gridEnd;
  if (syncEnd >= todayStr) {
    await inTransaction((connection) => syncRotationSchedules(connection, todayStr, syncEnd, { todayStr }));
  }

  const [configRows, allUsersRows, overrideRows, dbScheduleRows, holidayRows] = await Promise.all([
    query(`SELECT room_name, start_date::text AS start_date, member_order FROM picket_rotation_config WHERE id = 1`),
    query(`SELECT id, nim, name, email, division, role, status, avatar_url FROM users WHERE deleted_at IS NULL ORDER BY name`),
    query(
      `SELECT schedule_date::text AS schedule_date, user_id, room_name, reason
       FROM picket_rotation_overrides WHERE schedule_date BETWEEN ? AND ?`,
      [gridStart, gridEnd],
    ),
    query(
      `SELECT s.id AS schedule_id, s.schedule_date::text AS schedule_date, s.room_name,
         a.id AS assignment_id, a.user_id, a.status AS assignment_status,
         pa.session_status, pa.arrival_status,
         EXISTS(
           SELECT 1 FROM leave_requests l
           WHERE l.schedule_type = 'picket' AND l.assignment_id = a.id AND l.status = 'pending'
         ) AS has_pending_leave,
         EXISTS(
           SELECT 1 FROM shift_swaps sw
           WHERE sw.schedule_type = 'picket'
             AND sw.status IN ('pending_substitute', 'pending_admin')
             AND (sw.requester_assignment_id = a.id OR sw.substitute_assignment_id = a.id)
         ) AS has_pending_swap
       FROM picket_schedules s
       LEFT JOIN picket_schedule_assignments a ON a.picket_schedule_id = s.id
       LEFT JOIN picket_attendances pa ON pa.picket_schedule_id = s.id AND pa.user_id = a.user_id
       WHERE s.schedule_date BETWEEN ? AND ? AND s.deleted_at IS NULL
       ORDER BY s.schedule_date ASC, s.id ASC, a.id ASC`,
      [gridStart, gridEnd],
    ),
    query(
      `SELECT id, title, start_date::text AS start_date, end_date::text AS end_date, created_at
       FROM picket_holidays ORDER BY start_date ASC, id ASC`,
    ),
  ]);

  const config = configRows[0] || { room_name: 'Lab Komputer', start_date: todayStr, member_order: [] };
  const allUsers = allUsersRows.map((row) => ({ ...mapStaffOption(row), status: row.status }));
  const userById = new Map(allUsers.map((user) => [user.id, user]));
  const activeStaff = allUsers.filter((user) => user.status === 'active');
  const activeSet = new Set(activeStaff.map((user) => user.id));
  const rawOrder = Array.isArray(config.member_order) ? config.member_order.map(Number) : [];
  const activeOrder = rawOrder.filter((id) => activeSet.has(id));

  const overridesByDate = new Map(overrideRows.map((row) => [row.schedule_date, row]));
  const holidaySet = expandHolidayDates(holidayRows);
  const holidayTitleByDate = new Map();
  for (const h of holidayRows) {
    for (const d of eachDateInRange(h.start_date, h.end_date)) {
      if (!holidayTitleByDate.has(d)) holidayTitleByDate.set(d, h.title);
    }
  }
  const dbEntriesByDate = new Map();
  for (const row of dbScheduleRows) {
    const list = dbEntriesByDate.get(row.schedule_date) || [];
    list.push(row);
    dbEntriesByDate.set(row.schedule_date, list);
  }

  const weekdayDates = eachDateInRange(gridStart, gridEnd).filter(isWeekday);
  const shiftCounts = new Map();
  const days = weekdayDates.map((dateStr) => {
    const override = overridesByDate.get(dateStr) || null;
    const holidayTitle = holidayTitleByDate.get(dateStr) || null;
    const isHoliday = Boolean(holidayTitle);
    const entries = (dbEntriesByDate.get(dateStr) || []).filter((entry) => entry.assignment_id);
    const hasAttendance = entries.some((entry) => Boolean(entry.session_status));
    const hasPendingRequest = entries.some((entry) => entry.has_pending_leave || entry.has_pending_swap);
    const myEntry = entries.find((entry) => Number(entry.user_id) === Number(currentUserId));
    const primaryEntry = myEntry || entries[0] || null;
    const inMonth = dateStr.startsWith(month);

    let userId = null;
    let roomName = config.room_name;
    let source = 'empty';
    if (primaryEntry) {
      userId = Number(primaryEntry.user_id);
      roomName = primaryEntry.room_name;
      source = hasAttendance ? 'attendance' : override ? 'override' : isHoliday ? 'holiday' : 'template';
    } else if (override) {
      userId = override.user_id ? Number(override.user_id) : null;
      roomName = override.room_name || config.room_name;
      source = userId ? 'override' : isHoliday ? 'holiday' : 'empty';
    } else if (isHoliday) {
      userId = null;
      source = 'holiday';
    } else if (dateStr < todayStr && activeOrder.length > 0) {
      userId = pickRotationUserId(dateStr, activeOrder, config.start_date, holidaySet);
      source = userId ? 'template' : 'empty';
    }

    if (inMonth) {
      if (entries.length) {
        for (const entry of entries) {
          const uid = Number(entry.user_id);
          shiftCounts.set(uid, (shiftCounts.get(uid) || 0) + 1);
        }
      } else if (userId) {
        shiftCounts.set(userId, (shiftCounts.get(userId) || 0) + 1);
      }
    }

    const assignedUser = userId ? userById.get(userId) || null : null;
    let lockedReason = null;
    if (hasAttendance) {
      lockedReason = 'Sudah ada absensi pada tanggal ini.';
    } else if (hasPendingRequest) {
      lockedReason = 'Terdapat pengajuan izin atau tukar jadwal yang masih menunggu keputusan.';
    }

    return {
      date: dateStr,
      dayNumber: Number(dateStr.slice(-2)),
      inMonth,
      isToday: dateStr === todayStr,
      isPast: dateStr < todayStr,
      isHoliday,
      holidayTitle,
      source,
      roomName,
      reason: override?.reason || '',
      isOverride: Boolean(override),
      scheduleId: primaryEntry ? String(primaryEntry.schedule_id) : null,
      assignmentId: myEntry ? String(myEntry.assignment_id) : (primaryEntry ? String(primaryEntry.assignment_id) : null),
      userId,
      userName: assignedUser?.name || null,
      userEmail: assignedUser?.email || null,
      userAvatarUrl: assignedUser?.avatarUrl || null,
      extraUsersCount: Math.max(0, entries.length - 1),
      sessionStatus: primaryEntry?.session_status || null,
      arrivalStatus: primaryEntry?.arrival_status || null,
      assignmentStatus: primaryEntry?.assignment_status || null,
      hasAttendance,
      lockedReason,
    };
  });

  const monthDays = days.filter((day) => day.inMonth);
  const holidayWeekdays = monthDays.filter((day) => day.isHoliday && day.userId === null).length;
  const activeMonthDays = monthDays.filter((day) => !day.isHoliday || day.userId !== null);
  const assignedWeekdays = activeMonthDays.filter((day) => day.userId !== null).length;
  const staffIds = new Set([
    ...activeStaff.map((staff) => staff.id),
    ...Array.from(shiftCounts.keys()),
  ]);
  const staffStats = Array.from(staffIds)
    .map((id) => {
      const user = userById.get(id);
      const shiftCount = shiftCounts.get(id) || 0;
      return {
        userId: id,
        name: user?.name || `Asisten #${id}`,
        email: user?.email || '',
        division: user?.division || '',
        role: user?.role || 'aslab',
        avatarUrl: user?.avatarUrl || null,
        shiftCount,
        hours: Number((shiftCount * PICKET_SHIFT_HOURS).toFixed(1)),
      };
    })
    .sort((a, b) => (b.shiftCount - a.shiftCount) || a.name.localeCompare(b.name));

  return {
    month,
    today: todayStr,
    monthStart,
    monthEnd,
    gridStart,
    gridEnd,
    template: {
      roomName: config.room_name,
      startDate: config.start_date,
      memberOrder: activeOrder,
    },
    holidays: holidayRows.map((row) => ({
      id: String(row.id),
      title: row.title,
      startDate: row.start_date,
      endDate: row.end_date,
      createdAt: row.created_at,
    })),
    days,
    workload: {
      totalWeekdays: activeMonthDays.length,
      holidayWeekdays,
      assignedWeekdays,
      unassignedWeekdays: activeMonthDays.length - assignedWeekdays,
      hoursPerShift: PICKET_SHIFT_HOURS,
      staffStats,
    },
    staffOptions: activeStaff.map(({ status: _status, ...rest }) => rest),
  };
}

apiRouter.get('/schedules/rotation-template', asyncRoute(async (_req, res) => {
  json(res, await buildRotationTemplatePayload());
}));

apiRouter.put('/schedules/rotation-template', requirePermission('manage_schedules'), asyncRoute(async (req, res) => {
  const input = validateBody(z.object({
    roomName: z.string().trim().min(2, 'Nama ruangan minimal 2 karakter.').max(120),
    startDate: dateSchema,
    memberOrder: z.array(z.coerce.number().int().positive()).max(50),
  }), req.body);

  if (new Set(input.memberOrder).size !== input.memberOrder.length) {
    throw new HttpError(400, 'Akun tidak boleh dimasukkan lebih dari sekali dalam urutan rotasi.', 'DUPLICATE_ROTATION_MEMBER');
  }

  await inTransaction(async (connection) => {
    if (input.memberOrder.length) {
      const placeholders = input.memberOrder.map(() => '?').join(',');
      const [users] = await connection.execute(
        `SELECT id FROM users WHERE id IN (${placeholders}) AND status = 'active' AND deleted_at IS NULL`,
        input.memberOrder,
      );
      if (users.length !== input.memberOrder.length) {
        throw new HttpError(400, 'Satu atau lebih akun tidak aktif atau tidak ditemukan.', 'INVALID_ROTATION_MEMBER');
      }
    }

    await connection.execute(
      `INSERT INTO picket_rotation_config (id, room_name, start_date, member_order, updated_by)
       VALUES (
         1,
         ?,
         ?,
         (SELECT COALESCE(ARRAY_AGG(elem::bigint ORDER BY ord), '{}'::bigint[])
          FROM jsonb_array_elements_text(?::jsonb) WITH ORDINALITY AS t(elem, ord)),
         ?
       )
       ON CONFLICT (id) DO UPDATE SET
         room_name = EXCLUDED.room_name,
         start_date = EXCLUDED.start_date,
         member_order = EXCLUDED.member_order,
         updated_by = EXCLUDED.updated_by`,
      [input.roomName, input.startDate, JSON.stringify(input.memberOrder), req.user.id],
    );

    const meta = await getServerDateMeta(connection);
    await syncRotationSchedules(connection, meta.today, addDays(meta.today, 62), { todayStr: meta.today });
  });

  broadcastEvent('schedules');
  json(res, await buildRotationTemplatePayload());
}));

apiRouter.get('/schedules/calendar', asyncRoute(async (req, res) => {
  const monthParam = typeof req.query.month === 'string' && req.query.month.trim()
    ? req.query.month.trim()
    : undefined;
  json(res, await buildCalendarPayload(monthParam, req.user.id));
}));

apiRouter.put('/schedules/calendar/:date', requirePermission('manage_schedules'), asyncRoute(async (req, res) => {
  const dateStr = dateSchema.parse(req.params.date);
  if (!isWeekday(dateStr)) {
    throw new HttpError(400, 'Jadwal piket hanya tersedia untuk hari Senin sampai Jumat.', 'WEEKEND_NOT_ALLOWED');
  }
  const input = validateBody(z.object({
    userId: z.coerce.number().int().positive().nullable(),
    reason: z.string().trim().max(255).optional().default(''),
  }), req.body);

  await inTransaction(async (connection) => {
    if (input.userId !== null) {
      const [users] = await connection.execute(
        `SELECT id FROM users WHERE id = ? AND status = 'active' AND deleted_at IS NULL`,
        [input.userId],
      );
      if (!users[0]) {
        throw new HttpError(400, 'Akun petugas tidak aktif atau tidak ditemukan.', 'INVALID_ASSISTANT');
      }
    }

    const [attendances] = await connection.execute(
      `SELECT pa.id FROM picket_attendances pa
       JOIN picket_schedules s ON s.id = pa.picket_schedule_id
       WHERE s.schedule_date = ? AND s.deleted_at IS NULL
       LIMIT 1`,
      [dateStr],
    );
    if (attendances[0]) {
      throw new HttpError(409, 'Tanggal ini sudah memiliki riwayat absensi dan tidak dapat diubah.', 'SCHEDULE_HAS_ATTENDANCE');
    }

    const [pendingRefs] = await connection.execute(
      `SELECT l.id FROM leave_requests l
       JOIN picket_schedule_assignments a ON a.id = l.assignment_id
       JOIN picket_schedules s ON s.id = a.picket_schedule_id
       WHERE l.schedule_type = 'picket' AND l.status = 'pending' AND s.schedule_date = ? AND s.deleted_at IS NULL
       UNION ALL
       SELECT sw.id FROM shift_swaps sw
       JOIN picket_schedule_assignments a ON (a.id = sw.requester_assignment_id OR a.id = sw.substitute_assignment_id)
       JOIN picket_schedules s ON s.id = a.picket_schedule_id
       WHERE sw.schedule_type = 'picket' AND sw.status IN ('pending_substitute', 'pending_admin')
         AND s.schedule_date = ? AND s.deleted_at IS NULL
       LIMIT 1`,
      [dateStr, dateStr],
    );
    if (pendingRefs[0]) {
      throw new HttpError(409, 'Tanggal ini masih memiliki pengajuan izin atau tukar jadwal yang menunggu keputusan.', 'SCHEDULE_HAS_PENDING_REQUESTS');
    }

    await connection.execute(
      `INSERT INTO picket_rotation_overrides (schedule_date, user_id, reason, updated_by)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (schedule_date) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         reason = EXCLUDED.reason,
         updated_by = EXCLUDED.updated_by`,
      [dateStr, input.userId, input.reason, req.user.id],
    );

    const meta = await getServerDateMeta(connection);
    await syncRotationSchedules(connection, dateStr, dateStr, { todayStr: meta.today, forceDate: dateStr });
  });

  broadcastEvent('schedules');
  json(res, {
    date: dateStr,
    userId: input.userId,
    reason: input.reason,
    message: input.userId ? 'Petugas piket tanggal ini berhasil diperbarui.' : 'Tanggal ini dikosongkan dari piket.',
  });
}));

apiRouter.delete('/schedules/calendar/:date/override', requirePermission('manage_schedules'), asyncRoute(async (req, res) => {
  const dateStr = dateSchema.parse(req.params.date);
  await inTransaction(async (connection) => {
    const [attendances] = await connection.execute(
      `SELECT pa.id FROM picket_attendances pa
       JOIN picket_schedules s ON s.id = pa.picket_schedule_id
       WHERE s.schedule_date = ? AND s.deleted_at IS NULL
       LIMIT 1`,
      [dateStr],
    );
    if (attendances[0]) {
      throw new HttpError(409, 'Tanggal ini sudah memiliki riwayat absensi dan tidak dapat direset.', 'SCHEDULE_HAS_ATTENDANCE');
    }

    const [pendingRefs] = await connection.execute(
      `SELECT l.id FROM leave_requests l
       JOIN picket_schedule_assignments a ON a.id = l.assignment_id
       JOIN picket_schedules s ON s.id = a.picket_schedule_id
       WHERE l.schedule_type = 'picket' AND l.status = 'pending' AND s.schedule_date = ? AND s.deleted_at IS NULL
       UNION ALL
       SELECT sw.id FROM shift_swaps sw
       JOIN picket_schedule_assignments a ON (a.id = sw.requester_assignment_id OR a.id = sw.substitute_assignment_id)
       JOIN picket_schedules s ON s.id = a.picket_schedule_id
       WHERE sw.schedule_type = 'picket' AND sw.status IN ('pending_substitute', 'pending_admin')
         AND s.schedule_date = ? AND s.deleted_at IS NULL
       LIMIT 1`,
      [dateStr, dateStr],
    );
    if (pendingRefs[0]) {
      throw new HttpError(409, 'Tanggal ini masih memiliki pengajuan izin atau tukar jadwal yang menunggu keputusan.', 'SCHEDULE_HAS_PENDING_REQUESTS');
    }

    await connection.execute(`DELETE FROM picket_rotation_overrides WHERE schedule_date = ?`, [dateStr]);
    const meta = await getServerDateMeta(connection);
    if (dateStr >= meta.today) {
      await syncRotationSchedules(connection, dateStr, dateStr, { todayStr: meta.today, forceDate: dateStr });
    } else {
      await connection.execute(
        `UPDATE picket_schedules s SET deleted_at = NOW()
         WHERE s.schedule_date = ? AND s.deleted_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM picket_attendances pa WHERE pa.picket_schedule_id = s.id)
           AND NOT EXISTS (SELECT 1 FROM picket_schedule_assignments a WHERE a.picket_schedule_id = s.id AND a.status <> 'scheduled')`,
        [dateStr],
      );
    }
  });

  broadcastEvent('schedules');
  json(res, { date: dateStr, message: 'Jadwal tanggal dikembalikan ke template urutan mingguan.' });
}));

apiRouter.get('/schedules/holidays', asyncRoute(async (_req, res) => {
  const rows = await query(
    `SELECT id, title, start_date::text AS start_date, end_date::text AS end_date, created_at
     FROM picket_holidays ORDER BY start_date ASC, id ASC`,
  );
  json(res, rows.map((row) => ({
    id: String(row.id),
    title: row.title,
    startDate: row.start_date,
    endDate: row.end_date,
    createdAt: row.created_at,
  })));
}));

apiRouter.post('/schedules/holidays', requirePermission('manage_schedules'), asyncRoute(async (req, res) => {
  const input = validateBody(z.object({
    title: z.string().trim().min(2, 'Nama hari libur minimal 2 karakter.').max(150),
    startDate: dateSchema,
    endDate: dateSchema.optional(),
  }), req.body);
  const startDate = input.startDate;
  const endDate = input.endDate || input.startDate;
  if (endDate < startDate) {
    throw new HttpError(400, 'Tanggal selesai libur harus sama atau setelah tanggal mulai.', 'INVALID_HOLIDAY_RANGE');
  }

  const holiday = await inTransaction(async (connection) => {
    const [attendances] = await connection.execute(
      `SELECT pa.id FROM picket_attendances pa
       JOIN picket_schedules s ON s.id = pa.picket_schedule_id
       WHERE s.schedule_date BETWEEN ? AND ? AND s.deleted_at IS NULL
       LIMIT 1`,
      [startDate, endDate],
    );
    if (attendances[0]) {
      throw new HttpError(409, 'Rentang tanggal libur berisi jadwal yang sudah memiliki absensi.', 'HOLIDAY_HAS_ATTENDANCE');
    }

    const [inserted] = await connection.execute(
      `INSERT INTO picket_holidays (title, start_date, end_date, created_by)
       VALUES (?, ?, ?, ?)
       RETURNING id, title, start_date::text AS start_date, end_date::text AS end_date, created_at`,
      [input.title, startDate, endDate, req.user.id],
    );

    const meta = await getServerDateMeta(connection);
    const defaultEnd = addDays(meta.today, 90);
    const syncStart = meta.today;
    const syncEnd = endDate > defaultEnd ? endDate : defaultEnd;
    await syncRotationSchedules(connection, syncStart, syncEnd, { todayStr: meta.today });
    return inserted[0];
  });

  broadcastEvent('schedules');
  json(res, {
    id: String(holiday.id),
    title: holiday.title,
    startDate: holiday.start_date,
    endDate: holiday.end_date,
    createdAt: holiday.created_at,
  }, 201);
}));

apiRouter.delete('/schedules/holidays/:id', requirePermission('manage_schedules'), asyncRoute(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  await inTransaction(async (connection) => {
    const [rows] = await connection.execute(
      `DELETE FROM picket_holidays WHERE id = ?
       RETURNING id, end_date::text AS end_date`,
      [id],
    );
    if (!rows[0]) {
      throw new HttpError(404, 'Hari libur tidak ditemukan.', 'HOLIDAY_NOT_FOUND');
    }
    const meta = await getServerDateMeta(connection);
    const defaultEnd = addDays(meta.today, 90);
    const syncEnd = rows[0].end_date > defaultEnd ? rows[0].end_date : defaultEnd;
    await syncRotationSchedules(connection, meta.today, syncEnd, { todayStr: meta.today });
  });
  broadcastEvent('schedules');
  json(res, { message: 'Hari libur dihapus dan rotasi piket diperbarui.' });
}));

apiRouter.get('/schedules', asyncRoute(async (req, res) => {
  const input = validateBody(z.object({
    kind: z.enum(['picket', 'teaching']).optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
  }), req.query);
  const filters = { startDate: input.startDate, endDate: input.endDate };
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    throw new HttpError(400, 'Tanggal awal harus sebelum tanggal akhir.', 'INVALID_DATE_RANGE');
  }
  if (!input.kind || input.kind === 'picket') {
    const meta = await getServerDateMeta();
    const maxSyncEnd = addDays(meta.today, 90);
    const defaultSyncEnd = addDays(meta.today, 31);
    const requestedEnd = filters.endDate && filters.endDate > defaultSyncEnd ? filters.endDate : defaultSyncEnd;
    const syncEnd = requestedEnd > maxSyncEnd ? maxSyncEnd : requestedEnd;
    if (syncEnd >= meta.today) {
      await inTransaction((connection) => syncRotationSchedules(connection, meta.today, syncEnd, { todayStr: meta.today }));
    }
  }
  const types = input.kind ? [input.kind] : ['picket', 'teaching'];
  const results = await Promise.all(types.map((type) => makeScheduleQuery(
    req.user.id,
    hasPermission(req.user, 'manage_schedules'),
    type,
    filters,
  )));
  json(res, results.flat().sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)));
}));

apiRouter.post('/schedules', requirePermission('manage_schedules'), asyncRoute(async (req, res) => {
  const raw = validateBody(schedulePayloadSchema, req.body);
  if (new Set(raw.assistantIds).size !== raw.assistantIds.length) {
    throw new HttpError(400, 'Asisten tidak boleh dipilih lebih dari sekali.', 'DUPLICATE_ASSISTANT');
  }
  if (raw.kind === 'teaching') validateScheduleTime(raw.startTime, raw.endTime);
  const id = await inTransaction(async (connection) => {
    const placeholders = raw.assistantIds.map(() => '?').join(',');
    const [users] = await connection.execute(
      `SELECT id FROM users WHERE id IN (${placeholders}) AND status = 'active' AND deleted_at IS NULL`,
      raw.assistantIds,
    );
    if (users.length !== raw.assistantIds.length) throw new HttpError(400, 'Satu atau lebih asisten tidak aktif.', 'INVALID_ASSISTANT');
    let result;
    if (raw.kind === 'picket') {
      [, result] = await connection.execute(
        `INSERT INTO picket_schedules (schedule_date, start_time, end_time, room_name)
         VALUES (?, '07:30:00', '17:00:00', ?) RETURNING id`,
        [raw.date, raw.roomName],
      );
      for (const assistantId of raw.assistantIds) {
        await connection.execute(`INSERT INTO picket_schedule_assignments (picket_schedule_id, user_id) VALUES (?, ?)`, [result.insertId, assistantId]);
      }
    } else {
      [, result] = await connection.execute(
        `INSERT INTO teaching_schedules
          (course_name, class_name, room_name, lecturer_name, schedule_date, start_time, end_time, semester)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        [raw.courseName, raw.className, raw.roomName, raw.lecturerName, raw.date, raw.startTime, raw.endTime, raw.semester],
      );
      for (const assistantId of raw.assistantIds) {
        await connection.execute(`INSERT INTO teaching_assignments (teaching_schedule_id, user_id) VALUES (?, ?)`, [result.insertId, assistantId]);
      }
    }
    return result.insertId;
  });
  broadcastEvent('schedules');
  json(res, { id: String(id), message: 'Jadwal berhasil dibuat.' }, 201);
}));

apiRouter.patch('/schedules/:kind/:id', requirePermission('manage_schedules'), asyncRoute(async (req, res) => {
  const kind = z.enum(['picket', 'teaching']).parse(req.params.kind);
  const id = idSchema.parse(req.params.id);
  const input = validateBody(schedulePayloadSchema, req.body);
  if (input.kind !== kind) {
    throw new HttpError(400, 'Jenis jadwal tidak sesuai dengan data yang dikirim.', 'SCHEDULE_KIND_MISMATCH');
  }
  if (new Set(input.assistantIds).size !== input.assistantIds.length) {
    throw new HttpError(400, 'Asisten tidak boleh dipilih lebih dari sekali.', 'DUPLICATE_ASSISTANT');
  }
  if (kind === 'teaching') validateScheduleTime(input.startTime, input.endTime);

  await inTransaction(async (connection) => {
    const tables = scheduleTypeMap[kind];
    const [existing] = await connection.execute(
      `SELECT id FROM ${tables.schedules} WHERE id = ? AND deleted_at IS NULL FOR UPDATE`,
      [id],
    );
    if (!existing[0]) throw new HttpError(404, 'Jadwal tidak ditemukan.', 'SCHEDULE_NOT_FOUND');

    const [attendance] = await connection.execute(
      `SELECT id FROM ${tables.attendance} WHERE ${tables.scheduleId} = ? LIMIT 1`,
      [id],
    );
    if (attendance[0]) {
      throw new HttpError(409, 'Jadwal yang sudah memiliki riwayat absensi tidak dapat diubah.', 'SCHEDULE_HAS_ATTENDANCE');
    }

    const placeholders = input.assistantIds.map(() => '?').join(',');
    const [users] = await connection.execute(
      `SELECT id FROM users WHERE id IN (${placeholders}) AND status = 'active' AND deleted_at IS NULL`,
      input.assistantIds,
    );
    if (users.length !== input.assistantIds.length) {
      throw new HttpError(400, 'Satu atau lebih asisten tidak aktif.', 'INVALID_ASSISTANT');
    }

    if (kind === 'picket') {
      await connection.execute(
        `UPDATE picket_schedules SET schedule_date = ?, room_name = ? WHERE id = ?`,
        [input.date, input.roomName, id],
      );
    } else {
      await connection.execute(
        `UPDATE teaching_schedules
         SET course_name = ?, class_name = ?, room_name = ?, lecturer_name = ?,
           schedule_date = ?, start_time = ?, end_time = ?, semester = ?
         WHERE id = ?`,
        [
          input.courseName,
          input.className,
          input.roomName,
          input.lecturerName,
          input.date,
          input.startTime,
          input.endTime,
          input.semester,
          id,
        ],
      );
    }

    const [currentAssignments] = await connection.execute(
      `SELECT id, user_id FROM ${tables.assignments} WHERE ${tables.scheduleId} = ?`,
      [id],
    );
    const selectedIds = new Set(input.assistantIds.map(String));
    const removedAssignmentIds = currentAssignments
      .filter((assignment) => !selectedIds.has(String(assignment.user_id)))
      .map((assignment) => assignment.id);
    if (removedAssignmentIds.length) {
      const removedPlaceholders = removedAssignmentIds.map(() => '?').join(',');
      const [pendingReferences] = await connection.execute(
        `SELECT id FROM leave_requests
         WHERE schedule_type = ? AND assignment_id IN (${removedPlaceholders}) AND status = 'pending'
         UNION ALL
         SELECT id FROM shift_swaps
         WHERE schedule_type = ? AND status IN ('pending_substitute', 'pending_admin')
           AND (requester_assignment_id IN (${removedPlaceholders}) OR substitute_assignment_id IN (${removedPlaceholders}))
         LIMIT 1`,
        [
          kind,
          ...removedAssignmentIds,
          kind,
          ...removedAssignmentIds,
          ...removedAssignmentIds,
        ],
      );
      if (pendingReferences[0]) {
        throw new HttpError(
          409,
          'Asisten yang dihapus masih memiliki permintaan izin atau tukar jadwal yang menunggu keputusan.',
          'SCHEDULE_HAS_PENDING_REQUESTS',
        );
      }
      await connection.execute(
        `DELETE FROM ${tables.assignments} WHERE id IN (${removedPlaceholders})`,
        removedAssignmentIds,
      );
    }
    for (const assistantId of input.assistantIds) {
      await connection.execute(
        `INSERT INTO ${tables.assignments} (${tables.scheduleId}, user_id) VALUES (?, ?)
         ON CONFLICT (${tables.scheduleId}, user_id) DO NOTHING`,
        [id, assistantId],
      );
    }
  });
  broadcastEvent('schedules');
  json(res, { id: String(id), message: 'Jadwal berhasil diperbarui.' });
}));

apiRouter.delete('/schedules/:kind/:id', requirePermission('manage_schedules'), asyncRoute(async (req, res) => {
  const kind = z.enum(['picket', 'teaching']).parse(req.params.kind);
  const id = idSchema.parse(req.params.id);
  const tables = scheduleTypeMap[kind];
  const photoPaths = await inTransaction(async (connection) => {
    const [schedules] = await connection.execute(
      `SELECT id FROM ${tables.schedules} WHERE id = ? FOR UPDATE`,
      [id],
    );
    if (!schedules[0]) throw new HttpError(404, 'Jadwal tidak ditemukan.', 'SCHEDULE_NOT_FOUND');

    const [attendances] = await connection.execute(
      `SELECT check_in_photo_url, check_out_photo_url FROM ${tables.attendance} WHERE ${tables.scheduleId} = ?`,
      [id],
    );
    const paths = attendances.flatMap((attendance) => [
      attendance.check_in_photo_url,
      attendance.check_out_photo_url,
    ]);

    const [assignments] = await connection.execute(
      `SELECT id FROM ${tables.assignments} WHERE ${tables.scheduleId} = ?`,
      [id],
    );
    const assignmentIds = assignments.map((assignment) => assignment.id);
    if (assignmentIds.length) {
      const placeholders = assignmentIds.map(() => '?').join(',');
      const [leaveRequests] = await connection.execute(
        `SELECT proof_photo_url FROM leave_requests
         WHERE schedule_type = ? AND assignment_id IN (${placeholders})`,
        [kind, ...assignmentIds],
      );
      paths.push(...leaveRequests.map((leave) => leave.proof_photo_url));

      await connection.execute(
        `DELETE FROM leave_requests WHERE schedule_type = ? AND assignment_id IN (${placeholders})`,
        [kind, ...assignmentIds],
      );
      await connection.execute(
        `DELETE FROM shift_swaps
         WHERE schedule_type = ?
           AND (requester_assignment_id IN (${placeholders}) OR substitute_assignment_id IN (${placeholders}))`,
        [kind, ...assignmentIds, ...assignmentIds],
      );
    }

    await connection.execute(
      `DELETE FROM ${tables.attendance} WHERE ${tables.scheduleId} = ?`,
      [id],
    );
    await connection.execute(
      `DELETE FROM ${tables.assignments} WHERE ${tables.scheduleId} = ?`,
      [id],
    );
    await connection.execute(`DELETE FROM ${tables.schedules} WHERE id = ?`, [id]);
    return [...new Set(paths.filter(Boolean))];
  });

  let photoCleanupFailed = false;
  for (const photoPath of photoPaths) {
    try {
      await removePrivatePhoto(photoPath);
    } catch (error) {
      photoCleanupFailed = true;
      console.error('Failed to remove schedule-related photo after permanent deletion.', error);
    }
  }
  broadcastEvent('schedules');
  json(res, {
    message: 'Jadwal dan data terkait berhasil dihapus permanen.',
    ...(photoCleanupFailed
      ? { cleanupWarning: 'Jadwal sudah terhapus, tetapi sebagian file foto terkait gagal dibersihkan.' }
      : {}),
  });
}));

apiRouter.get('/announcements', asyncRoute(async (_req, res) => {
  const rows = await query(`SELECT a.id, a.title, a.content, a.created_at, u.id AS author_id, u.name AS author, u.role, u.avatar_url AS author_avatar_url,
      (SELECT COUNT(*)::integer FROM announcement_comments c WHERE c.announcement_id = a.id AND c.deleted_at IS NULL) AS comment_count
    FROM announcements a JOIN users u ON u.id = a.created_by
    WHERE a.is_active = TRUE ORDER BY a.created_at DESC`);
  json(res, rows.map((row) => ({
    id: String(row.id),
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    author: row.author,
    role: row.role,
    authorAvatarUrl: avatarMediaUrl(row.author_id, row.author_avatar_url),
    commentCount: Number(row.comment_count || 0),
  })));
}));

apiRouter.post('/announcements', requirePermission('manage_announcements'), asyncRoute(async (req, res) => {
  const input = validateBody(z.object({
    title: z.string().trim().min(3, 'Judul minimal 3 karakter.').max(180),
    content: z.string().trim().min(5, 'Isi pengumuman minimal 5 karakter.').max(10000),
  }), req.body);
  const rows = await query(`INSERT INTO announcements (title, content, created_by) VALUES (?, ?, ?) RETURNING id`, [input.title, input.content, req.user.id]);
  broadcastEvent('announcements');
  void sendPushToUsers(null, {
    title: 'Pengumuman Baru · LabInfor',
    body: input.title,
    url: '/announcements',
    tag: `announcement-${rows[0].id}`,
  });
  json(res, { id: String(rows[0].id), ...input }, 201);
}));

apiRouter.delete('/announcements/:id', requirePermission('manage_announcements'), asyncRoute(async (req, res) => {
  const [, result] = await execute(`UPDATE announcements SET is_active = FALSE WHERE id = ? AND is_active = TRUE`, [idSchema.parse(req.params.id)]);
  if (!result.affectedRows) throw new HttpError(404, 'Pengumuman tidak ditemukan.', 'ANNOUNCEMENT_NOT_FOUND');
  broadcastEvent('announcements');
  json(res, { message: 'Pengumuman diarsipkan.' });
}));

apiRouter.get('/announcements/:id/comments', asyncRoute(async (req, res) => {
  const announcementId = idSchema.parse(req.params.id);
  const existing = await query(`SELECT id FROM announcements WHERE id = ? AND is_active = TRUE`, [announcementId]);
  if (!existing[0]) throw new HttpError(404, 'Pengumuman tidak ditemukan.', 'ANNOUNCEMENT_NOT_FOUND');
  const rows = await query(
    `SELECT c.id, c.announcement_id, c.user_id, c.content, c.created_at,
       u.name AS author, u.role, u.avatar_url
     FROM announcement_comments c
     JOIN users u ON u.id = c.user_id AND u.deleted_at IS NULL
     WHERE c.announcement_id = ? AND c.deleted_at IS NULL
     ORDER BY c.created_at ASC, c.id ASC`,
    [announcementId],
  );
  json(res, rows.map((row) => ({
    id: String(row.id),
    announcementId: String(row.announcement_id),
    userId: Number(row.user_id),
    author: row.author,
    role: row.role,
    avatarUrl: avatarMediaUrl(row.user_id, row.avatar_url),
    content: row.content,
    createdAt: row.created_at,
  })));
}));

apiRouter.post('/announcements/:id/comments', asyncRoute(async (req, res) => {
  const announcementId = idSchema.parse(req.params.id);
  const input = validateBody(z.object({
    content: z.string().trim().min(1, 'Komentar tidak boleh kosong.').max(2000),
  }), req.body);
  const existing = await query(`SELECT id FROM announcements WHERE id = ? AND is_active = TRUE`, [announcementId]);
  if (!existing[0]) throw new HttpError(404, 'Pengumuman tidak ditemukan.', 'ANNOUNCEMENT_NOT_FOUND');
  const inserted = await query(
    `INSERT INTO announcement_comments (announcement_id, user_id, content)
     VALUES (?, ?, ?) RETURNING id, announcement_id, user_id, content, created_at`,
    [announcementId, req.user.id, input.content],
  );
  const row = inserted[0];
  broadcastEvent('announcements', { announcementId: String(announcementId) });
  json(res, {
    id: String(row.id),
    announcementId: String(row.announcement_id),
    userId: Number(row.user_id),
    author: req.user.name,
    role: req.user.role,
    avatarUrl: avatarMediaUrl(req.user.id, req.user.avatar_url),
    content: row.content,
    createdAt: row.created_at,
  }, 201);
}));

apiRouter.delete('/announcements/:id/comments/:commentId', asyncRoute(async (req, res) => {
  const announcementId = idSchema.parse(req.params.id);
  const commentId = idSchema.parse(req.params.commentId);
  const rows = await query(
    `SELECT id, user_id FROM announcement_comments
     WHERE id = ? AND announcement_id = ? AND deleted_at IS NULL`,
    [commentId, announcementId],
  );
  if (!rows[0]) throw new HttpError(404, 'Komentar tidak ditemukan.', 'COMMENT_NOT_FOUND');
  if (!hasPermission(req.user, 'manage_announcements') && Number(rows[0].user_id) !== Number(req.user.id)) {
    throw new HttpError(403, 'Anda tidak dapat menghapus komentar orang lain.', 'FORBIDDEN');
  }
  await execute(`UPDATE announcement_comments SET deleted_at = NOW() WHERE id = ?`, [commentId]);
  broadcastEvent('announcements', { announcementId: String(announcementId) });
  json(res, { message: 'Komentar dihapus.' });
}));

apiRouter.get('/utilities', asyncRoute(async (req, res) => {
  const canViewResponses = hasPermission(req.user, 'view_utility_responses');
  const rows = await query(
    `SELECT id, title, description, url, response_url, form_kind, category, sort_order, is_active, created_at, updated_at
     FROM utility_links WHERE is_active = TRUE ORDER BY sort_order ASC, id ASC`,
  );
  json(res, rows.map((row) => mapUtilityLink(row, canViewResponses)));
}));

apiRouter.get('/users/assistants', asyncRoute(async (_req, res) => {
  const rows = await query(`SELECT id, nim, name, email, division, role, avatar_url FROM users
    WHERE status = 'active' AND deleted_at IS NULL ORDER BY name`);
  json(res, rows.map(mapStaffOption));
}));

apiRouter.post('/attendances/:kind/check-in', upload.single('photo'), asyncRoute(async (req, res) => {
  const kind = z.enum(['picket', 'teaching']).parse(req.params.kind);
  const scheduleId = idSchema.parse(req.body.scheduleId);
  if (!req.file) throw new HttpError(400, 'Foto check-in dari kamera wajib disertakan.', 'PHOTO_REQUIRED');
  const schedule = await getScheduleForUser(kind, scheduleId, req.user.id);
  const attendanceTable = scheduleTypeMap[kind].attendance;
  const scheduleColumn = scheduleTypeMap[kind].scheduleId;
  const prior = await query(`SELECT * FROM ${attendanceTable} WHERE ${scheduleColumn} = ? AND user_id = ?`, [scheduleId, req.user.id]);
  if (prior[0]) {
    if (prior[0].session_status === 'in_progress' || prior[0].session_status === 'completed') {
      return json(res, { id: String(prior[0].id), sessionStatus: prior[0].session_status, arrivalStatus: prior[0].arrival_status, idempotent: true });
    }
    throw new HttpError(409, 'Absensi untuk jadwal ini sudah tercatat.', 'ATTENDANCE_EXISTS');
  }
  const { arrivalStatus } = await validateCheckInWindow(schedule, kind === 'picket' ? 'picket_tolerance_minutes' : 'teaching_tolerance_minutes');
  const photoPath = await savePhoto(req.file, 'attendance');
  try {
    const result = await query(
      `INSERT INTO ${attendanceTable} (${scheduleColumn}, user_id, ${kind === 'teaching' ? 'session_date, ' : ''}check_in_time, check_in_photo_url, arrival_status, session_status)
       VALUES (?, ?, ${kind === 'teaching' ? '?, ' : ''}NOW(), ?, ?, 'in_progress') RETURNING id`,
      kind === 'teaching'
        ? [scheduleId, req.user.id, schedule.schedule_date, photoPath, arrivalStatus]
        : [scheduleId, req.user.id, photoPath, arrivalStatus],
    );
    broadcastEvent('attendances');
    json(res, { id: String(result[0].id), sessionStatus: 'in_progress', arrivalStatus }, 201);
  } catch (error) {
    await removePrivatePhoto(photoPath);
    if (error.code === '23505') {
      const current = await query(`SELECT id, session_status, arrival_status FROM ${attendanceTable} WHERE ${scheduleColumn} = ? AND user_id = ?`, [scheduleId, req.user.id]);
      if (current[0]) return json(res, { id: String(current[0].id), sessionStatus: current[0].session_status, arrivalStatus: current[0].arrival_status, idempotent: true });
    }
    throw error;
  }
}));

apiRouter.post('/attendances/:kind/check-out', upload.fields([{ name: 'photo', maxCount: 1 }, { name: 'cleanlinessPhoto', maxCount: 1 }]), asyncRoute(async (req, res) => {
  const kind = z.enum(['picket', 'teaching']).parse(req.params.kind);
  const scheduleId = idSchema.parse(req.body.scheduleId);
  const filesMap = req.files && typeof req.files === 'object' ? req.files : {};
  const mainFile = Array.isArray(filesMap.photo) ? filesMap.photo[0] : req.file;
  const cleanlinessFile = Array.isArray(filesMap.cleanlinessPhoto) ? filesMap.cleanlinessPhoto[0] : null;
  if (!mainFile) throw new HttpError(400, 'Foto absen pulang (Bukti Kehadiran 3) wajib disertakan.', 'PHOTO_REQUIRED');
  if (kind === 'picket' && !cleanlinessFile) {
    throw new HttpError(400, 'Foto kebersihan laboratorium (Bukti Kehadiran 2) wajib disertakan.', 'CLEANLINESS_PHOTO_REQUIRED');
  }
  const fields = validateBody(kind === 'picket' ? picketCheckOutSchema : teachingCheckOutSchema, req.body);
  const tables = scheduleTypeMap[kind];
  const rows = await query(
    `SELECT * FROM ${tables.attendance} WHERE ${tables.scheduleId} = ? AND user_id = ?`,
    [scheduleId, req.user.id],
  );
  const current = rows[0];
  if (!current) throw new HttpError(409, 'Lakukan absen masuk terlebih dahulu.', 'CHECK_IN_REQUIRED');
  if (current.session_status === 'completed') return json(res, { id: String(current.id), sessionStatus: 'completed', idempotent: true });
  if (current.session_status !== 'in_progress') throw new HttpError(409, 'Sesi absensi ini tidak dapat diselesaikan.', 'INVALID_ATTENDANCE_STATE');
  const photoPath = await savePhoto(mainFile, 'attendance');
  const cleanlinessPhotoPath = kind === 'picket' && cleanlinessFile ? await savePhoto(cleanlinessFile, 'attendance') : null;
  try {
    await inTransaction(async (connection) => {
      let sql;
      let params;
      if (kind === 'picket') {
        sql = `UPDATE picket_attendances
          SET check_out_time = NOW(),
              check_out_photo_url = ?,
              cleanliness_photo_url = ?,
              activity_log = ?,
              closing_checklist = ?,
              has_technical_issue = ?,
              technical_issue_notes = ?,
              has_equipment_loan = ?,
              equipment_loan_notes = ?,
              future_suggestions = ?,
              session_status = 'completed'
          WHERE id = ? AND session_status = 'in_progress'`;
        params = [
          photoPath,
          cleanlinessPhotoPath,
          fields.activityLog,
          JSON.stringify(fields.closingChecklist),
          Boolean(fields.hasTechnicalIssue),
          fields.technicalIssueNotes,
          Boolean(fields.hasEquipmentLoan),
          fields.equipmentLoanNotes,
          fields.futureSuggestions,
          current.id,
        ];
      } else {
        sql = `UPDATE teaching_attendances SET check_out_time = NOW(), check_out_photo_url = ?,
          meeting_number = ?, topic_taught = ?, students_present = ?, lab_notes = ?,
          session_status = 'completed' WHERE id = ? AND session_status = 'in_progress'`;
        params = [photoPath, fields.meetingNumber, fields.topicTaught, fields.studentsPresent, fields.labNotes, current.id];
      }
      const [, updated] = await connection.execute(sql, params);
      if (!updated.affectedRows) throw new HttpError(409, 'Sesi absensi telah berubah. Muat ulang jadwal.', 'ATTENDANCE_STATE_CHANGED');
      await connection.execute(
        `UPDATE ${tables.assignments} SET status = 'completed' WHERE ${tables.scheduleId} = ? AND user_id = ?`,
        [scheduleId, req.user.id],
      );
    });
    broadcastEvent('attendances');
    json(res, { id: String(current.id), sessionStatus: 'completed' });
  } catch (error) {
    await removePrivatePhoto(photoPath);
    if (cleanlinessPhotoPath) await removePrivatePhoto(cleanlinessPhotoPath);
    throw error;
  }
}));

apiRouter.get('/attendances', asyncRoute(async (req, res) => {
  const filters = validateBody(z.object({
    kind: z.enum(['picket', 'teaching']).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2000).max(2200).optional(),
  }), req.query);
  const allUsers = hasAnyPermission(req.user, ['manage_settings', 'manage_schedules']) ? 1 : 0;
  const types = filters.kind ? [filters.kind] : ['picket', 'teaching'];
  const lists = await Promise.all(types.map(async (kind) => {
    const tables = scheduleTypeMap[kind];
    const dateColumn = kind === 'picket' ? 'p.check_in_time' : 't.check_in_time';
    const condition = [];
    const params = [allUsers, req.user.id];
    if (filters.month) { condition.push(`EXTRACT(MONTH FROM ${dateColumn} AT TIME ZONE 'Asia/Jakarta') = ?`); params.push(filters.month); }
    if (filters.year) { condition.push(`EXTRACT(YEAR FROM ${dateColumn} AT TIME ZONE 'Asia/Jakarta') = ?`); params.push(filters.year); }
    const detail = kind === 'picket'
      ? `s.room_name AS detail, 'Piket Laboratorium' AS title, NULL AS class_name,
         p.activity_log AS topic, NULL AS students_present, p.closing_checklist,
         p.technical_issue_notes AS notes, p.future_suggestions,
         p.cleanliness_photo_url, p.has_technical_issue, p.has_equipment_loan, p.equipment_loan_notes`
      : `CONCAT(s.class_name, ' · ', s.room_name) AS detail, s.course_name AS title, s.class_name,
         t.topic_taught AS topic, t.students_present, NULL AS closing_checklist,
         t.lab_notes AS notes, NULL AS future_suggestions,
         NULL AS cleanliness_photo_url, FALSE AS has_technical_issue, FALSE AS has_equipment_loan, NULL AS equipment_loan_notes`;
    const idFields = kind === 'picket'
      ? 'p.id, u.name AS user_name, u.nim AS user_nim, p.check_in_time, p.check_out_time, p.arrival_status, p.session_status, p.check_in_photo_url, p.check_out_photo_url'
      : 't.id, u.name AS user_name, u.nim AS user_nim, t.check_in_time, t.check_out_time, t.arrival_status, t.session_status, t.check_in_photo_url, t.check_out_photo_url';
    const queryText = `SELECT ${idFields}, ${detail}, '${kind}' AS kind
      FROM ${tables.attendance} ${kind === 'picket' ? 'p' : 't'}
      JOIN ${tables.schedules} s ON s.id = ${kind === 'picket' ? 'p.picket_schedule_id' : 't.teaching_schedule_id'}
      JOIN users u ON u.id = ${kind === 'picket' ? 'p.user_id' : 't.user_id'}
      WHERE (? = 1 OR ${kind === 'picket' ? 'p.user_id' : 't.user_id'} = ?) ${condition.length ? 'AND ' + condition.join(' AND ') : ''}
      ORDER BY ${dateColumn} DESC`;
    return (await query(queryText, params)).map((row) => ({
      id: String(row.id),
      kind,
      userName: row.user_name,
      userNim: row.user_nim,
      title: row.title,
      detail: row.detail,
      className: row.class_name,
      checkIn: row.check_in_time,
      checkOut: row.check_out_time,
      arrivalStatus: row.arrival_status,
      sessionStatus: row.session_status,
      topic: row.topic,
      studentsPresent: row.students_present,
      closingChecklist: typeof row.closing_checklist === 'string' ? JSON.parse(row.closing_checklist) : row.closing_checklist,
      notes: row.notes,
      futureSuggestions: row.future_suggestions,
      hasTechnicalIssue: Boolean(row.has_technical_issue),
      hasEquipmentLoan: Boolean(row.has_equipment_loan),
      equipmentLoanNotes: row.equipment_loan_notes || null,
      checkInPhotoUrl: `/api/media/attendance/${kind}/${row.id}/check-in`,
      cleanlinessPhotoUrl: row.cleanliness_photo_url ? `/api/media/attendance/${kind}/${row.id}/cleanliness` : null,
      checkOutPhotoUrl: row.check_out_photo_url ? `/api/media/attendance/${kind}/${row.id}/check-out` : null,
    }));
  }));
  json(res, lists.flat().sort((a, b) => String(b.checkIn).localeCompare(String(a.checkIn))));
}));

apiRouter.get('/stats', asyncRoute(async (req, res) => {
  const allUsers = hasPermission(req.user, 'manage_settings') ? 1 : 0;
  const userId = req.user.id;
  const rows = await query(
    `SELECT
      (SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (check_out_time - check_in_time)) / 60), 0)
       FROM picket_attendances WHERE (? = 1 OR user_id = ?) AND session_status = 'completed'
       AND check_in_time >= DATE_TRUNC('month', CURRENT_DATE)
       AND check_in_time < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month') AS picket_minutes,
      (SELECT COUNT(*) FROM teaching_attendances WHERE (? = 1 OR user_id = ?) AND session_status = 'completed'
       AND check_in_time >= DATE_TRUNC('month', CURRENT_DATE)
       AND check_in_time < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month') AS teaching_sessions,
      (SELECT COUNT(*) FROM (
        SELECT arrival_status, check_in_time FROM picket_attendances WHERE (? = 1 OR user_id = ?)
        UNION ALL SELECT arrival_status, check_in_time FROM teaching_attendances WHERE (? = 1 OR user_id = ?)
      ) all_attendance WHERE arrival_status = 'late'
        AND check_in_time >= DATE_TRUNC('month', CURRENT_DATE)
        AND check_in_time < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month') AS late_count,
      (SELECT COUNT(*) FROM (
        SELECT session_status, check_in_time FROM picket_attendances WHERE (? = 1 OR user_id = ?)
        UNION ALL SELECT session_status, check_in_time FROM teaching_attendances WHERE (? = 1 OR user_id = ?)
      ) all_attendance WHERE session_status = 'incomplete'
        AND check_in_time >= DATE_TRUNC('month', CURRENT_DATE)
        AND check_in_time < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month') AS incomplete_count`,
    [allUsers, userId, allUsers, userId, allUsers, userId, allUsers, userId, allUsers, userId, allUsers, userId],
  );
  const summary = rows[0];
  json(res, {
    picketHours: Math.round(Number(summary.picket_minutes) / 60 * 10) / 10,
    teachingSessions: Number(summary.teaching_sessions),
    lateCount: Number(summary.late_count),
    incompleteCount: Number(summary.incomplete_count),
  });
}));

apiRouter.post('/leaves', upload.single('photo'), asyncRoute(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Foto bukti dari kamera wajib disertakan.', 'PHOTO_REQUIRED');
  const input = validateBody(z.object({
    scheduleType: z.enum(['picket', 'teaching']),
    assignmentId: idSchema,
    leaveType: z.enum(['sick', 'academic', 'other']),
    reason: minLength(10, 'Keterangan').max(5000),
  }), req.body);
  const tables = scheduleTypeMap[input.scheduleType];
  const assignments = await query(
    `SELECT a.id FROM ${tables.assignments} a JOIN ${tables.schedules} s ON s.id = a.${tables.scheduleId}
     WHERE a.id = ? AND a.user_id = ? AND a.status = 'scheduled' AND s.deleted_at IS NULL
       AND (s.schedule_date + s.start_time) > CURRENT_TIMESTAMP`,
    [input.assignmentId, req.user.id],
  );
  if (!assignments[0]) throw new HttpError(404, 'Penugasan belum ditemukan atau tidak dapat diajukan izinnya.', 'ASSIGNMENT_NOT_FOUND');
  const photoPath = await savePhoto(req.file, 'leave');
  try {
    const rows = await query(
      `INSERT INTO leave_requests (user_id, schedule_type, assignment_id, leave_type, reason, proof_photo_url)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
      [req.user.id, input.scheduleType, input.assignmentId, input.leaveType, input.reason, photoPath],
    );
    broadcastEvent('leaves');
    json(res, { id: String(rows[0].id), status: 'pending' }, 201);
  } catch (error) {
    await removePrivatePhoto(photoPath);
    throw error;
  }
}));

apiRouter.get('/leaves', asyncRoute(async (req, res) => {
  const rows = await query(`SELECT id, schedule_type, assignment_id, leave_type, reason, status, created_at
    FROM leave_requests WHERE user_id = ? ORDER BY created_at DESC`, [req.user.id]);
  json(res, rows.map((row) => ({ id: String(row.id), scheduleType: row.schedule_type, assignmentId: String(row.assignment_id), leaveType: row.leave_type, reason: row.reason, status: row.status, createdAt: row.created_at })));
}));

apiRouter.post('/swaps', asyncRoute(async (req, res) => {
  const input = validateBody(z.object({
    scheduleType: z.enum(['picket', 'teaching']),
    requesterAssignmentId: idSchema,
    substituteId: idSchema,
    substituteAssignmentId: idSchema.optional(),
    reason: minLength(10, 'Alasan').max(5000),
  }), req.body);
  if (Number(input.substituteId) === Number(req.user.id)) throw new HttpError(400, 'Pilih asisten pengganti yang berbeda.', 'INVALID_SUBSTITUTE');
  const tables = scheduleTypeMap[input.scheduleType];
  const [requester, substitute] = await Promise.all([
    query(`SELECT a.id FROM ${tables.assignments} a JOIN ${tables.schedules} s ON s.id = a.${tables.scheduleId}
      WHERE a.id = ? AND a.user_id = ? AND a.status = 'scheduled' AND s.deleted_at IS NULL
        AND (s.schedule_date + s.start_time) > CURRENT_TIMESTAMP`, [input.requesterAssignmentId, req.user.id]),
    query(`SELECT id FROM users WHERE id = ? AND status = 'active' AND deleted_at IS NULL`, [input.substituteId]),
  ]);
  if (!requester[0]) throw new HttpError(404, 'Penugasan tidak ditemukan.', 'ASSIGNMENT_NOT_FOUND');
  if (!substitute[0]) throw new HttpError(404, 'Asisten pengganti tidak ditemukan.', 'SUBSTITUTE_NOT_FOUND');
  if (input.substituteAssignmentId) {
    const reverse = await query(
      `SELECT a.id FROM ${tables.assignments} a JOIN ${tables.schedules} s ON s.id = a.${tables.scheduleId}
       WHERE a.id = ? AND a.user_id = ? AND a.status = 'scheduled' AND s.deleted_at IS NULL
         AND (s.schedule_date + s.start_time) > CURRENT_TIMESTAMP`,
      [input.substituteAssignmentId, input.substituteId],
    );
    if (!reverse[0]) throw new HttpError(404, 'Jadwal barter tidak ditemukan.', 'SUBSTITUTE_ASSIGNMENT_NOT_FOUND');
  }
  const rows = await query(
    `INSERT INTO shift_swaps (requester_id, substitute_id, schedule_type, requester_assignment_id, substitute_assignment_id, reason)
     VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
    [req.user.id, input.substituteId, input.scheduleType, input.requesterAssignmentId, input.substituteAssignmentId || null, input.reason],
  );
  broadcastEvent('swaps');
  json(res, { id: String(rows[0].id), status: 'pending_substitute' }, 201);
}));

apiRouter.get('/swaps', asyncRoute(async (req, res) => {
  const rows = await query(`SELECT sw.id, sw.requester_id, sw.substitute_id, sw.schedule_type,
    sw.requester_assignment_id, sw.substitute_assignment_id, sw.reason, sw.status, sw.created_at,
    requester.name AS requester_name, substitute.name AS substitute_name
    FROM shift_swaps sw JOIN users requester ON requester.id = sw.requester_id
    JOIN users substitute ON substitute.id = sw.substitute_id
    WHERE (? = 1 OR sw.requester_id = ? OR sw.substitute_id = ?)
    ORDER BY sw.created_at DESC`, [hasPermission(req.user, 'manage_approvals') ? 1 : 0, req.user.id, req.user.id]);
  json(res, rows.map((row) => ({
    id: String(row.id), requesterId: Number(row.requester_id), substituteId: Number(row.substitute_id),
    scheduleType: row.schedule_type, requesterAssignmentId: String(row.requester_assignment_id),
    substituteAssignmentId: row.substitute_assignment_id ? String(row.substitute_assignment_id) : null,
    reason: row.reason, status: row.status, createdAt: row.created_at,
    requesterName: row.requester_name, substituteName: row.substitute_name,
  })));
}));

apiRouter.patch('/swaps/:id/substitute-decision', asyncRoute(async (req, res) => {
  const { approve } = validateBody(z.object({ approve: z.boolean() }), req.body);
  const [, result] = await execute(
    `UPDATE shift_swaps SET status = ? WHERE id = ? AND substitute_id = ? AND status = 'pending_substitute'`,
    [approve ? 'pending_admin' : 'rejected', idSchema.parse(req.params.id), req.user.id],
  );
  if (!result.affectedRows) throw new HttpError(404, 'Permintaan tidak ditemukan atau sudah ditinjau.', 'SWAP_NOT_FOUND');
  broadcastEvent('swaps');
  json(res, { status: approve ? 'pending_admin' : 'rejected' });
}));

apiRouter.get('/admin/users', requireAnyPermission(['manage_accounts', 'manage_roles']), asyncRoute(async (req, res) => {
  const status = z.enum(['pending', 'active', 'inactive']).optional().parse(req.query.status);
  const rows = await query(
    `SELECT id, nim, name, email, phone, division, role, status, avatar_url, created_at,
       is_superadmin, role_preset, permissions
     FROM users WHERE deleted_at IS NULL ${status ? 'AND status = ?' : ''}
     ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
       CASE WHEN is_superadmin THEN 0 WHEN role = 'admin' OR cardinality(permissions) > 0 THEN 1 ELSE 2 END,
       created_at DESC`,
    status ? [status] : [],
  );
  json(res, rows.map(userPublic));
}));

apiRouter.post('/admin/users', requirePermission('manage_accounts'), asyncRoute(async (req, res) => {
  const input = validateBody(createAssistantSchema, req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const rows = await query(
    `INSERT INTO users (nim, name, email, password_hash, phone, division, role, status)
     VALUES (?, ?, ?, ?, ?, ?, 'aslab', ?)
     RETURNING id, nim, name, email, phone, division, role, status, avatar_url, created_at, is_superadmin, role_preset, permissions`,
    [input.nim, input.name, input.email, passwordHash, input.phone, input.division, input.status],
  );
  broadcastEvent('users');
  json(res, userPublic(rows[0]), 201);
}));

apiRouter.patch('/admin/users/:id', requirePermission('manage_accounts'), asyncRoute(async (req, res) => {
  const input = validateBody(updateAssistantSchema, req.body);
  const id = idSchema.parse(req.params.id);
  const passwordHash = input.password ? await bcrypt.hash(input.password, 12) : null;
  const user = await inTransaction(async (connection) => {
    const [existing] = await connection.execute(
      `SELECT id, email, role, status, is_superadmin, role_preset, permissions
       FROM users WHERE id = ? AND deleted_at IS NULL FOR UPDATE`,
      [id],
    );
    if (!existing[0]) throw new HttpError(404, 'Akun pengguna tidak ditemukan.', 'USER_NOT_FOUND');
    if (isSuperAdmin(existing[0]) && input.status !== 'active') {
      throw new HttpError(403, 'Akun Superadmin tidak dapat dinonaktifkan.', 'CANNOT_DEACTIVATE_SUPERADMIN');
    }
    if (isSuperAdmin(existing[0]) && !isSuperAdmin(req.user)) {
      throw new HttpError(403, 'Hanya Superadmin yang dapat mengubah akun Superadmin.', 'FORBIDDEN');
    }
    if (existing[0].role === 'admin' && input.status !== 'active') {
      if (Number(existing[0].id) === Number(req.user.id)) {
        throw new HttpError(400, 'Tidak dapat menonaktifkan akun sendiri.', 'CANNOT_DEACTIVATE_SELF');
      }
      const [admins] = await connection.execute(
        `SELECT COUNT(*)::integer AS cnt FROM users
         WHERE status = 'active' AND deleted_at IS NULL
           AND (is_superadmin = TRUE OR role = 'admin' OR 'manage_roles' = ANY(permissions))`,
      );
      if (Number(admins[0].cnt) <= 1) {
        throw new HttpError(400, 'Minimal harus ada satu pengelola hak akses aktif.', 'LAST_ADMIN_REQUIRED');
      }
    }
    const [rows] = await connection.execute(
      `UPDATE users SET nim = ?, name = ?, email = ?, phone = ?, division = ?,
        status = ?, password_hash = COALESCE(?, password_hash), auth_version = auth_version + 1
       WHERE id = ? AND deleted_at IS NULL
       RETURNING id, nim, name, email, phone, division, role, status, avatar_url, created_at, is_superadmin, role_preset, permissions`,
      [input.nim, input.name, input.email, input.phone, input.division, input.status, passwordHash, id],
    );
    await connection.execute(
      `UPDATE user_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL`,
      [id],
    );
    return rows[0];
  });
  broadcastEvent('users');
  json(res, userPublic(user));
}));

apiRouter.delete('/admin/users/:id', requirePermission('manage_accounts'), asyncRoute(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  await inTransaction(async (connection) => {
    const [users] = await connection.execute(
      `SELECT id, email, role, status, is_superadmin, permissions
       FROM users WHERE id = ? AND deleted_at IS NULL FOR UPDATE`,
      [id],
    );
    if (!users[0]) throw new HttpError(404, 'Akun pengguna tidak ditemukan.', 'USER_NOT_FOUND');
    if (isSuperAdmin(users[0])) {
      throw new HttpError(403, 'Akun Superadmin tidak dapat dihapus.', 'CANNOT_DELETE_SUPERADMIN');
    }
    if (Number(users[0].id) === Number(req.user.id)) {
      throw new HttpError(400, 'Tidak dapat menghapus akun sendiri.', 'CANNOT_DELETE_SELF');
    }
    if (users[0].status === 'active' && (users[0].role === 'admin' || (Array.isArray(users[0].permissions) && users[0].permissions.includes('manage_roles')))) {
      const [admins] = await connection.execute(
        `SELECT COUNT(*)::integer AS cnt FROM users
         WHERE status = 'active' AND deleted_at IS NULL
           AND (is_superadmin = TRUE OR role = 'admin' OR 'manage_roles' = ANY(permissions))`,
      );
      if (Number(admins[0].cnt) <= 1) {
        throw new HttpError(400, 'Minimal harus ada satu pengelola hak akses aktif.', 'LAST_ADMIN_REQUIRED');
      }
    }
    await connection.execute(
      `UPDATE users SET status = 'inactive', deleted_at = NOW(), auth_version = auth_version + 1 WHERE id = ?`,
      [id],
    );
    await connection.execute(
      `UPDATE user_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL`,
      [id],
    );
  });
  broadcastEvent('users');
  json(res, { message: 'Akun pengguna dihapus dan sesi aktif telah dicabut.' });
}));

apiRouter.patch('/admin/users/:id/role', requirePermission('manage_roles'), asyncRoute(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const input = validateBody(z.object({
    rolePreset: z.enum(['aslab', 'ketua', 'wakil', 'afo', 'akademia', 'custom']).optional(),
    permissions: z.array(z.enum(ALL_PERMISSIONS)).optional(),
    role: z.enum(['aslab', 'admin']).optional(),
  }).refine(
    (data) => Boolean(data.rolePreset) || Boolean(data.role),
    'rolePreset atau role wajib diisi.',
  ), req.body);

  const resolved = resolveRolePresetPayload(input);
  const updated = await inTransaction(async (connection) => {
    const [existing] = await connection.execute(
      `SELECT id, email, role, status, is_superadmin, role_preset, permissions
       FROM users WHERE id = ? AND deleted_at IS NULL FOR UPDATE`,
      [id],
    );
    if (!existing[0]) {
      throw new HttpError(404, 'Akun pengguna tidak ditemukan.', 'USER_NOT_FOUND');
    }
    if (isSuperAdmin(existing[0])) {
      throw new HttpError(403, 'Hak akses Superadmin tidak dapat diubah.', 'CANNOT_MODIFY_SUPERADMIN');
    }
    if (resolved.permissions.length > 0 && existing[0].status !== 'active') {
      throw new HttpError(400, 'Hanya akun berstatus aktif yang dapat diberi hak akses.', 'USER_NOT_ACTIVE');
    }
    if (Number(existing[0].id) === Number(req.user.id) && !resolved.permissions.includes('manage_roles')) {
      throw new HttpError(400, 'Tidak dapat mencabut hak kelola peran dari akun sendiri.', 'CANNOT_DEMOTE_SELF');
    }
    const hadRoleManager = existing[0].role === 'admin'
      || (Array.isArray(existing[0].permissions) && existing[0].permissions.includes('manage_roles'));
    if (hadRoleManager && !resolved.permissions.includes('manage_roles')) {
      const [admins] = await connection.execute(
        `SELECT COUNT(*)::integer AS cnt FROM users
         WHERE status = 'active' AND deleted_at IS NULL
           AND (is_superadmin = TRUE OR role = 'admin' OR 'manage_roles' = ANY(permissions))`,
      );
      if (Number(admins[0].cnt) <= 1) {
        throw new HttpError(400, 'Minimal harus ada satu pengelola hak akses aktif.', 'LAST_ADMIN_REQUIRED');
      }
    }
    const [rows] = await connection.execute(
      `UPDATE users
       SET role = ?,
           role_preset = ?,
           permissions = (
             SELECT COALESCE(ARRAY_AGG(elem::text ORDER BY ord), '{}'::text[])
             FROM jsonb_array_elements_text(?::jsonb) WITH ORDINALITY AS t(elem, ord)
           )
       WHERE id = ? AND deleted_at IS NULL
       RETURNING id, nim, name, email, phone, division, role, status, avatar_url, created_at,
         is_superadmin, role_preset, permissions`,
      [resolved.role, resolved.rolePreset, JSON.stringify(resolved.permissions), id],
    );
    return rows[0];
  });
  broadcastEvent('users');
  json(res, userPublic(updated));
}));

apiRouter.patch('/admin/users/:id/status', requirePermission('manage_accounts'), asyncRoute(async (req, res) => {
  const { status } = validateBody(z.object({ status: z.enum(['active', 'inactive']) }), req.body);
  const [, result] = await execute(
    `UPDATE users SET status = ? WHERE id = ? AND role = 'aslab' AND deleted_at IS NULL AND status = 'pending'`,
    [status, idSchema.parse(req.params.id)],
  );
  if (!result.affectedRows) throw new HttpError(404, 'Pendaftaran tidak ditemukan atau sudah ditinjau.', 'USER_NOT_FOUND');
  broadcastEvent('users');
  json(res, { status });
}));

apiRouter.get('/admin/leaves', requirePermission('manage_approvals'), asyncRoute(async (_req, res) => {
  const rows = await query(`SELECT l.id, l.user_id, u.name, l.schedule_type, l.assignment_id,
      l.leave_type, l.reason, l.status, l.created_at
    FROM leave_requests l JOIN users u ON u.id = l.user_id
    WHERE l.status = 'pending' ORDER BY l.created_at ASC`);
  json(res, rows.map((row) => ({
    id: String(row.id), userId: Number(row.user_id), name: row.name, scheduleType: row.schedule_type,
    assignmentId: String(row.assignment_id), leaveType: row.leave_type, reason: row.reason,
    status: row.status, createdAt: row.created_at,
    proofPhotoUrl: `/api/media/leaves/${row.id}`,
  })));
}));

apiRouter.patch('/admin/leaves/:id/decision', requirePermission('manage_approvals'), asyncRoute(async (req, res) => {
  const { approve } = validateBody(z.object({ approve: z.boolean() }), req.body);
  const status = approve ? 'approved' : 'rejected';
  await inTransaction(async (connection) => {
    const [rows] = await connection.execute(`SELECT * FROM leave_requests WHERE id = ? AND status = 'pending' FOR UPDATE`, [idSchema.parse(req.params.id)]);
    if (!rows[0]) throw new HttpError(404, 'Pengajuan tidak ditemukan atau sudah ditinjau.', 'LEAVE_NOT_FOUND');
    await connection.execute(`UPDATE leave_requests SET status = ?, reviewed_by = ? WHERE id = ?`, [status, req.user.id, rows[0].id]);
    if (approve) {
      const table = scheduleTypeMap[rows[0].schedule_type].assignments;
      await connection.execute(`UPDATE ${table} SET status = 'excused' WHERE id = ? AND user_id = ?`, [rows[0].assignment_id, rows[0].user_id]);
    }
  });
  broadcastEvent('leaves');
  json(res, { status });
}));

apiRouter.get('/admin/swaps', requirePermission('manage_approvals'), asyncRoute(async (_req, res) => {
  const rows = await query(`SELECT sw.id, sw.requester_id, requester.name AS requester_name, sw.substitute_id,
    substitute.name AS substitute_name, sw.schedule_type, sw.requester_assignment_id,
    sw.substitute_assignment_id, sw.reason, sw.status, sw.created_at
    FROM shift_swaps sw JOIN users requester ON requester.id = sw.requester_id
    JOIN users substitute ON substitute.id = sw.substitute_id
    WHERE sw.status = 'pending_admin' ORDER BY sw.created_at ASC`);
  json(res, rows.map((row) => ({
    id: String(row.id), requesterId: Number(row.requester_id), requesterName: row.requester_name,
    substituteId: Number(row.substitute_id), substituteName: row.substitute_name,
    scheduleType: row.schedule_type, requesterAssignmentId: String(row.requester_assignment_id),
    substituteAssignmentId: row.substitute_assignment_id ? String(row.substitute_assignment_id) : null,
    reason: row.reason, status: row.status, createdAt: row.created_at,
  })));
}));

apiRouter.patch('/admin/swaps/:id/decision', requirePermission('manage_approvals'), asyncRoute(async (req, res) => {
  const { approve } = validateBody(z.object({ approve: z.boolean() }), req.body);
  const status = approve ? 'approved' : 'rejected';
  await inTransaction(async (connection) => {
    const [requests] = await connection.execute(`SELECT * FROM shift_swaps WHERE id = ? AND status = 'pending_admin' FOR UPDATE`, [idSchema.parse(req.params.id)]);
    const swap = requests[0];
    if (!swap) throw new HttpError(404, 'Permintaan tidak ditemukan atau belum disetujui pengganti.', 'SWAP_NOT_FOUND');
    if (approve) {
      const tables = scheduleTypeMap[swap.schedule_type];
      const [assignment] = await connection.execute(
        `SELECT a.id, a.user_id, a.${tables.scheduleId} AS schedule_id
         FROM ${tables.assignments} a JOIN ${tables.schedules} s ON s.id = a.${tables.scheduleId}
         WHERE a.id = ? AND a.status = 'scheduled' AND s.deleted_at IS NULL
           AND (s.schedule_date + s.start_time) > CURRENT_TIMESTAMP FOR UPDATE`,
        [swap.requester_assignment_id],
      );
      if (!assignment[0] || Number(assignment[0].user_id) !== Number(swap.requester_id)) {
        throw new HttpError(409, 'Penugasan pemohon sudah berubah dan tidak dapat ditukar.', 'ASSIGNMENT_CHANGED');
      }
      let substituteAssignment = null;
      const [sameDateAssignment] = await connection.execute(
        `SELECT id FROM ${tables.assignments} WHERE ${tables.scheduleId} = (
          SELECT ${tables.scheduleId} FROM ${tables.assignments} WHERE id = ?
        ) AND user_id = ?`,
        [swap.requester_assignment_id, swap.substitute_id],
      );
      if (sameDateAssignment[0]) throw new HttpError(409, 'Pengganti sudah bertugas pada jadwal yang sama.', 'DUPLICATE_ASSIGNMENT');
      if (swap.substitute_assignment_id) {
        const [other] = await connection.execute(
          `SELECT a.id, a.user_id, a.${tables.scheduleId} AS schedule_id
           FROM ${tables.assignments} a JOIN ${tables.schedules} s ON s.id = a.${tables.scheduleId}
           WHERE a.id = ? AND a.status = 'scheduled' AND s.deleted_at IS NULL
             AND (s.schedule_date + s.start_time) > CURRENT_TIMESTAMP FOR UPDATE`,
          [swap.substitute_assignment_id],
        );
        if (!other[0] || Number(other[0].user_id) !== Number(swap.substitute_id)) {
          throw new HttpError(409, 'Penugasan barter sudah berubah.', 'ASSIGNMENT_CHANGED');
        }
        substituteAssignment = other[0];
      }
      const affectedScheduleIds = substituteAssignment
        ? [assignment[0].schedule_id, substituteAssignment.schedule_id]
        : [assignment[0].schedule_id];
      const placeholders = affectedScheduleIds.map(() => '?').join(',');
      const [existingAttendance] = await connection.execute(
        `SELECT id FROM ${tables.attendance}
         WHERE ${tables.scheduleId} IN (${placeholders}) AND user_id IN (?, ?) LIMIT 1 FOR UPDATE`,
        [...affectedScheduleIds, swap.requester_id, swap.substitute_id],
      );
      if (existingAttendance[0]) {
        throw new HttpError(409, 'Salah satu asisten sudah melakukan absensi pada jadwal ini.', 'ATTENDANCE_ALREADY_RECORDED');
      }
      if (substituteAssignment) {
        await connection.execute(`DELETE FROM ${tables.assignments} WHERE id IN (?, ?)`, [assignment[0].id, substituteAssignment.id]);
        await connection.execute(
          `INSERT INTO ${tables.assignments} (${tables.scheduleId}, user_id, status) VALUES (?, ?, 'scheduled')`,
          [assignment[0].schedule_id, swap.substitute_id],
        );
        await connection.execute(
          `INSERT INTO ${tables.assignments} (${tables.scheduleId}, user_id, status) VALUES (?, ?, 'scheduled')`,
          [substituteAssignment.schedule_id, swap.requester_id],
        );
      } else {
        await connection.execute(
          `UPDATE ${tables.assignments} SET user_id = ? WHERE id = ?`,
          [swap.substitute_id, swap.requester_assignment_id],
        );
      }
    }
    await connection.execute(`UPDATE shift_swaps SET status = ?, reviewed_by = ? WHERE id = ?`, [status, req.user.id, swap.id]);
  });
  broadcastEvent('swaps');
  json(res, { status });
}));

apiRouter.get('/admin/settings', requirePermission('manage_settings'), asyncRoute(async (_req, res) => {
  const rows = await query(`SELECT setting_key, setting_value, updated_at FROM app_settings ORDER BY setting_key`);
  json(res, Object.fromEntries(rows.map((row) => [row.setting_key, { value: row.setting_value, updatedAt: row.updated_at }])));
}));

apiRouter.patch('/admin/settings', requirePermission('manage_settings'), asyncRoute(async (req, res) => {
  const values = validateBody(z.object({
    picket_tolerance_minutes: z.coerce.number().int().min(0).max(180).optional(),
    teaching_tolerance_minutes: z.coerce.number().int().min(0).max(180).optional(),
    early_checkin_window_minutes: z.coerce.number().int().min(0).max(180).optional(),
    reminder_before_minutes: z.coerce.number().int().min(0).max(1440).optional(),
  }).refine((value) => Object.keys(value).length > 0, 'Minimal satu pengaturan harus diisi.'), req.body);
  await inTransaction(async (connection) => {
    for (const [key, value] of Object.entries(values)) {
      await connection.execute(
        `INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
         ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value`,
        [key, String(value)],
      );
    }
  });
  broadcastEvent('settings');
  json(res, values);
}));

apiRouter.get('/admin/utilities', requirePermission('manage_utilities'), asyncRoute(async (req, res) => {
  const canViewResponses = hasPermission(req.user, 'view_utility_responses');
  const rows = await query(
    `SELECT id, title, description, url, response_url, form_kind, category, sort_order, is_active, created_at, updated_at
     FROM utility_links ORDER BY sort_order ASC, id ASC`,
  );
  json(res, rows.map((row) => mapUtilityLink(row, canViewResponses)));
}));

apiRouter.post('/admin/utilities', requirePermission('manage_utilities'), asyncRoute(async (req, res) => {
  const canViewResponses = hasPermission(req.user, 'view_utility_responses');
  const input = validateBody(z.object({
    title: z.string().trim().min(2, 'Judul minimal 2 karakter.').max(150),
    description: z.string().trim().max(500).optional().default(''),
    url: optionalUtilityUrlSchema.optional().default(''),
    responseUrl: optionalUtilityUrlSchema.optional().default(''),
    formKind: utilityFormKindSchema.optional().default('general'),
    category: z.string().trim().min(2).max(60).optional().default('Form'),
    isActive: z.boolean().optional().default(true),
  }), req.body);
  const responseUrl = canViewResponses ? input.responseUrl : '';
  if (!input.url && !responseUrl) {
    throw new HttpError(400, 'Minimal isi salah satu Link Forms atau Link Response.', 'UTILITY_URL_REQUIRED');
  }
  const rows = await query(
    `INSERT INTO utility_links (title, description, url, response_url, form_kind, category, sort_order, is_active, created_by)
     VALUES (?, ?, ?, ?, ?, ?, COALESCE((SELECT MAX(sort_order) FROM utility_links), 0) + 1, ?, ?)
     RETURNING id, title, description, url, response_url, form_kind, category, sort_order, is_active, created_at, updated_at`,
    [input.title, input.description, input.url, responseUrl, input.formKind, input.category, input.isActive, req.user.id],
  );
  broadcastEvent('utilities');
  json(res, mapUtilityLink(rows[0], canViewResponses), 201);
}));

apiRouter.patch('/admin/utilities/reorder', requirePermission('manage_utilities'), asyncRoute(async (req, res) => {
  const { orderedIds } = validateBody(z.object({
    orderedIds: z.array(idSchema).min(1),
  }), req.body);
  if (new Set(orderedIds).size !== orderedIds.length) {
    throw new HttpError(400, 'Urutan ID utilitas tidak boleh duplikat.', 'DUPLICATE_UTILITY_ID');
  }
  await inTransaction(async (connection) => {
    for (let index = 0; index < orderedIds.length; index += 1) {
      await connection.execute(
        `UPDATE utility_links SET sort_order = ? WHERE id = ?`,
        [index + 1, orderedIds[index]],
      );
    }
  });
  broadcastEvent('utilities');
  json(res, { message: 'Urutan tautan utilitas diperbarui.' });
}));

apiRouter.patch('/admin/utilities/:id', requirePermission('manage_utilities'), asyncRoute(async (req, res) => {
  const canViewResponses = hasPermission(req.user, 'view_utility_responses');
  const id = idSchema.parse(req.params.id);
  const input = validateBody(z.object({
    title: z.string().trim().min(2, 'Judul minimal 2 karakter.').max(150).optional(),
    description: z.string().trim().max(500).optional(),
    url: optionalUtilityUrlSchema.optional(),
    responseUrl: optionalUtilityUrlSchema.optional(),
    formKind: utilityFormKindSchema.optional(),
    category: z.string().trim().min(2).max(60).optional(),
    isActive: z.boolean().optional(),
  }).refine((val) => Object.keys(val).length > 0, 'Minimal satu kolom harus diubah.'), req.body);

  const existing = await query(`SELECT * FROM utility_links WHERE id = ?`, [id]);
  if (!existing[0]) throw new HttpError(404, 'Tautan utilitas tidak ditemukan.', 'UTILITY_NOT_FOUND');

  const nextUrl = input.url ?? existing[0].url ?? '';
  const nextResponseUrl = canViewResponses
    ? (input.responseUrl ?? existing[0].response_url ?? '')
    : (existing[0].response_url ?? '');
  if (!nextUrl && !nextResponseUrl) {
    throw new HttpError(400, 'Minimal isi salah satu Link Forms atau Link Response.', 'UTILITY_URL_REQUIRED');
  }

  const rows = await query(
    `UPDATE utility_links
     SET title = ?, description = ?, url = ?, response_url = ?, form_kind = ?, category = ?, is_active = ?
     WHERE id = ?
     RETURNING id, title, description, url, response_url, form_kind, category, sort_order, is_active, created_at, updated_at`,
    [
      input.title ?? existing[0].title,
      input.description ?? existing[0].description,
      nextUrl,
      nextResponseUrl,
      input.formKind ?? existing[0].form_kind ?? 'general',
      input.category ?? existing[0].category,
      input.isActive !== undefined ? input.isActive : existing[0].is_active,
      id,
    ],
  );
  broadcastEvent('utilities');
  json(res, mapUtilityLink(rows[0], canViewResponses));
}));

apiRouter.delete('/admin/utilities/:id', requirePermission('manage_utilities'), asyncRoute(async (req, res) => {
  const [, result] = await execute(`DELETE FROM utility_links WHERE id = ?`, [idSchema.parse(req.params.id)]);
  if (!result.affectedRows) throw new HttpError(404, 'Tautan utilitas tidak ditemukan.', 'UTILITY_NOT_FOUND');
  broadcastEvent('utilities');
  json(res, { message: 'Tautan utilitas dihapus.' });
}));

apiRouter.get('/reports/attendance.csv', requirePermission('manage_settings'), asyncRoute(async (req, res) => {
  const { month, year } = validateBody(z.object({
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2000).max(2200).optional(),
  }), req.query);
  const picketConds = [];
  const teachingConds = [];
  const params = [];
  if (month) {
    picketConds.push(`EXTRACT(MONTH FROM p.check_in_time AT TIME ZONE 'Asia/Jakarta') = ?`);
    params.push(month);
  }
  if (year) {
    picketConds.push(`EXTRACT(YEAR FROM p.check_in_time AT TIME ZONE 'Asia/Jakarta') = ?`);
    params.push(year);
  }
  if (month) {
    teachingConds.push(`EXTRACT(MONTH FROM t.check_in_time AT TIME ZONE 'Asia/Jakarta') = ?`);
    params.push(month);
  }
  if (year) {
    teachingConds.push(`EXTRACT(YEAR FROM t.check_in_time AT TIME ZONE 'Asia/Jakarta') = ?`);
    params.push(year);
  }

  const rows = await query(
    `SELECT u.nim, u.name, 'picket' AS kind, s.room_name AS activity, p.check_in_time,
      p.check_out_time, p.arrival_status, p.session_status,
      p.activity_log AS summary_log, p.closing_checklist,
      p.has_technical_issue, p.technical_issue_notes,
      p.has_equipment_loan, p.equipment_loan_notes, p.future_suggestions,
      p.check_in_photo_url, p.cleanliness_photo_url, p.check_out_photo_url
     FROM picket_attendances p JOIN users u ON u.id = p.user_id
     JOIN picket_schedules s ON s.id = p.picket_schedule_id
     ${picketConds.length ? `WHERE ${picketConds.join(' AND ')}` : ''}
     UNION ALL
     SELECT u.nim, u.name, 'teaching', s.course_name, t.check_in_time,
      t.check_out_time, t.arrival_status, t.session_status,
      t.topic_taught AS summary_log, NULL::jsonb AS closing_checklist,
      FALSE AS has_technical_issue, t.lab_notes AS technical_issue_notes,
      FALSE AS has_equipment_loan, NULL AS equipment_loan_notes, NULL AS future_suggestions,
      t.check_in_photo_url, NULL AS cleanliness_photo_url, t.check_out_photo_url
     FROM teaching_attendances t JOIN users u ON u.id = t.user_id
     JOIN teaching_schedules s ON s.id = t.teaching_schedule_id
     ${teachingConds.length ? `WHERE ${teachingConds.join(' AND ')}` : ''}
     ORDER BY check_in_time DESC`,
    params,
  );
  const quote = (value) => {
    const text = String(value ?? '');
    const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replaceAll('"', '""')}"`;
  };
  const header = [
    'NIM',
    'Nama',
    'Jenis',
    'Aktivitas',
    'Check-in',
    'Check-out',
    'Kedatangan',
    'Status',
    'Ringkasan Kegiatan/Materi',
    'Checklist Piket',
    'Kendala Teknis',
    'Catatan Kendala',
    'Peminjaman/Pengembalian Alat',
    'Catatan Alat',
    'Saran',
    'Foto Datang',
    'Foto Kebersihan',
    'Foto Pulang',
  ];
  const formatChecklist = (rawChecklist) => {
    if (!rawChecklist) return '';
    const obj = typeof rawChecklist === 'string' ? JSON.parse(rawChecklist) : rawChecklist;
    const done = [
      obj.ac_projector_off && 'AC/Proyektor',
      obj.whiteboard_clean && 'Papan tulis',
      obj.chairs_tables_neat && 'Kursi/Meja',
      obj.lights_off && 'Lampu',
      obj.windows_doors_locked && 'Jendela/Pintu',
      obj.room_swept && 'Ruangan disapu',
    ].filter(Boolean);
    return `${done.length}/6 (${done.join('; ')})`;
  };
  const csv = [header.map(quote).join(',')]
    .concat(rows.map((row) => [
      row.nim,
      row.name,
      row.kind,
      row.activity,
      row.check_in_time,
      row.check_out_time,
      row.arrival_status,
      row.session_status,
      row.summary_log,
      formatChecklist(row.closing_checklist),
      row.has_technical_issue ? 'Ya' : 'Tidak',
      row.technical_issue_notes,
      row.has_equipment_loan ? 'Ya' : 'Tidak',
      row.equipment_loan_notes,
      row.future_suggestions,
      row.check_in_photo_url,
      row.cleanliness_photo_url,
      row.check_out_photo_url,
    ].map(quote).join(',')))
    .join('\r\n');
  const suffix = month && year ? `${year}-${String(month).padStart(2, '0')}` : year ? `${year}` : 'all';
  res.type('text/csv').attachment(`labassist-attendance-${suffix}.csv`).send(csv);
}));

apiRouter.get('/push/public-key', asyncRoute(async (_req, res) => {
  json(res, { publicKey: await getVapidPublicKey() });
}));

apiRouter.post('/push/subscribe', asyncRoute(async (req, res) => {
  const input = validateBody(z.object({
    endpoint: z.string().trim().url('Endpoint notifikasi tidak valid.').max(2000),
    keys: z.object({
      p256dh: z.string().trim().min(10).max(500),
      auth: z.string().trim().min(10).max(500),
    }),
  }), req.body);
  const userAgent = String(req.get('user-agent') || '').slice(0, 255);
  await query(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE
       SET user_id = EXCLUDED.user_id,
           p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth,
           user_agent = EXCLUDED.user_agent`,
    [req.user.id, input.endpoint, input.keys.p256dh, input.keys.auth, userAgent],
  );
  json(res, { subscribed: true }, 201);
}));

apiRouter.delete('/push/subscribe', asyncRoute(async (req, res) => {
  const endpoint = typeof req.body?.endpoint === 'string'
    ? req.body.endpoint.trim()
    : typeof req.query?.endpoint === 'string'
      ? req.query.endpoint.trim()
      : '';
  if (endpoint) {
    await query(`DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?`, [req.user.id, endpoint]);
  } else {
    await query(`DELETE FROM push_subscriptions WHERE user_id = ?`, [req.user.id]);
  }
  json(res, { subscribed: false });
}));

apiRouter.post('/push/test', asyncRoute(async (req, res) => {
  const result = await sendPushToUsers([req.user.id], {
    title: 'Tes Notifikasi · LabInfor',
    body: 'Push notification untuk pengumuman dan pengingat piket aktif di perangkat ini.',
    url: '/',
    tag: 'labinfor-test',
  });
  json(res, result);
}));

apiRouter.get('/media/attendance/:kind/:id/:side', asyncRoute(async (req, res) => {
  const kind = z.enum(['picket', 'teaching']).parse(req.params.kind);
  const side = z.enum(['check-in', 'cleanliness', 'check-out']).parse(req.params.side);
  if (side === 'cleanliness' && kind !== 'picket') {
    throw new HttpError(404, 'Foto tidak tersedia untuk jenis jadwal ini.', 'MEDIA_NOT_FOUND');
  }
  const id = idSchema.parse(req.params.id);
  const tables = scheduleTypeMap[kind];
  const photoColumn = side === 'check-in'
    ? 'check_in_photo_url'
    : side === 'cleanliness'
      ? 'cleanliness_photo_url'
      : 'check_out_photo_url';
  const rows = await query(
    `SELECT id, user_id, ${photoColumn} AS path FROM ${tables.attendance} WHERE id = ?`,
    [id],
  );
  if (!rows[0] || !rows[0].path) throw new HttpError(404, 'Foto tidak ditemukan.', 'MEDIA_NOT_FOUND');
  if (!hasAnyPermission(req.user, ['manage_settings', 'manage_schedules']) && Number(rows[0].user_id) !== Number(req.user.id)) {
    throw new HttpError(403, 'Anda tidak memiliki izin melihat foto ini.', 'FORBIDDEN');
  }
  const buffer = await readPrivatePhoto(rows[0].path);
  res.set('Cache-Control', 'private, no-store');
  res.type(rows[0].path.endsWith('.png') ? 'image/png' : rows[0].path.endsWith('.webp') ? 'image/webp' : 'image/jpeg').send(buffer);
}));

apiRouter.get('/media/avatars/:userId', asyncRoute(async (req, res) => {
  const userId = idSchema.parse(req.params.userId);
  const rows = await query(
    `SELECT avatar_url AS path FROM users WHERE id = ? AND deleted_at IS NULL`,
    [userId],
  );
  if (!rows[0] || !rows[0].path) throw new HttpError(404, 'Foto profil tidak ditemukan.', 'MEDIA_NOT_FOUND');
  const buffer = await readPrivatePhoto(rows[0].path);
  res.set('Cache-Control', 'private, max-age=3600');
  res.type(rows[0].path.endsWith('.png') ? 'image/png' : rows[0].path.endsWith('.webp') ? 'image/webp' : 'image/jpeg').send(buffer);
}));

apiRouter.get('/media/leaves/:id', asyncRoute(async (req, res) => {
  const rows = await query(`SELECT user_id, proof_photo_url AS path FROM leave_requests WHERE id = ?`, [idSchema.parse(req.params.id)]);
  if (!rows[0]) throw new HttpError(404, 'Foto bukti tidak ditemukan.', 'MEDIA_NOT_FOUND');
  if (!hasPermission(req.user, 'manage_approvals') && Number(rows[0].user_id) !== Number(req.user.id)) {
    throw new HttpError(403, 'Anda tidak memiliki izin melihat foto ini.', 'FORBIDDEN');
  }
  const buffer = await readPrivatePhoto(rows[0].path);
  res.set('Cache-Control', 'private, no-store').type('image/jpeg').send(buffer);
}));
