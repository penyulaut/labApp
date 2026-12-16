import { z } from 'zod';
import { HttpError } from './errors.js';

export const idSchema = z.coerce.number().int().positive('ID tidak valid.');
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD.').refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Tanggal tidak valid.');
export const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/, 'Format waktu harus HH:mm.');

export const registerSchema = z.object({
  name: z.string({ required_error: 'Nama lengkap wajib diisi.' })
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter.')
    .max(150, 'Nama lengkap maksimal 150 karakter.'),
  nim: z.string({ required_error: 'NIM wajib diisi.' })
    .trim()
    .min(4, 'NIM minimal 4 karakter (contoh: 2210512048).')
    .max(32, 'NIM maksimal 32 karakter.'),
  email: z.string({ required_error: 'Email wajib diisi.' })
    .trim()
    .email('Format email tidak valid (contoh: nama@kampus.ac.id).')
    .max(254, 'Email maksimal 254 karakter.')
    .transform((value) => value.toLowerCase()),
  phone: z.string({ required_error: 'Nomor WhatsApp wajib diisi.' })
    .trim()
    .min(8, 'Nomor WhatsApp minimal 8 angka/karakter.')
    .max(32, 'Nomor WhatsApp maksimal 32 karakter.'),
  division: z.string({ required_error: 'Divisi wajib diisi.' })
    .trim()
    .min(2, 'Divisi laboratorium minimal 2 karakter.')
    .max(80, 'Divisi laboratorium maksimal 80 karakter.'),
  password: z.string({ required_error: 'Password wajib diisi.' })
    .min(8, 'Password minimal 8 karakter.')
    .max(72, 'Password maksimal 72 karakter.'),
});

const adminAssistantFields = {
  name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(150),
  nim: z.string().trim().min(4, 'NIM minimal 4 karakter.').max(32),
  email: z.string().trim().email('Format email tidak valid.').max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().min(8, 'Nomor WhatsApp minimal 8 karakter.').max(32),
  division: z.string().trim().min(2, 'Divisi minimal 2 karakter.').max(80),
  status: z.enum(['pending', 'active', 'inactive']),
};

export const createAssistantSchema = z.object({
  ...adminAssistantFields,
  password: z.string().min(8, 'Password minimal 8 karakter.').max(72),
}).strict();

export const updateAssistantSchema = z.object({
  ...adminAssistantFields,
  password: z.string().min(8, 'Password baru minimal 8 karakter.').max(72).optional(),
}).strict();

const scheduleBaseFields = {
  kind: z.enum(['picket', 'teaching']),
  date: dateSchema,
  roomName: z.string().trim().min(2, 'Nama ruangan minimal 2 karakter.').max(120),
  assistantIds: z.array(idSchema).min(1, 'Pilih minimal satu asisten.').max(30),
};

export const schedulePayloadSchema = z.discriminatedUnion('kind', [
  z.object({ ...scheduleBaseFields, kind: z.literal('picket') }),
  z.object({
    ...scheduleBaseFields,
    kind: z.literal('teaching'),
    courseName: z.string().trim().min(2, 'Nama praktikum minimal 2 karakter.').max(180),
    className: z.string().trim().min(1, 'Nama kelas wajib diisi.').max(80),
    startTime: timeSchema,
    endTime: timeSchema,
    lecturerName: z.string().trim().min(2, 'Nama dosen minimal 2 karakter.').max(150),
    semester: z.string().trim().min(2, 'Semester minimal 2 karakter.').max(80),
  }),
]);

const closingChecklistSchema = z.preprocess((value) => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}, z.object({
  ac_projector_off: z.boolean(),
  whiteboard_clean: z.boolean(),
  chairs_tables_neat: z.boolean(),
  lights_off: z.boolean(),
  windows_doors_locked: z.boolean(),
  room_swept: z.boolean(),
}).strict());

const booleanFromMultipart = z.preprocess((value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0' || lower === '') return false;
  }
  return value;
}, z.boolean());

export const picketCheckOutSchema = z.object({
  activityLog: z.string().trim().min(10, 'Log kegiatan piket minimal 10 karakter.').max(5000),
  closingChecklist: closingChecklistSchema,
  hasTechnicalIssue: booleanFromMultipart.optional().default(false),
  technicalIssueNotes: z.string().trim().max(5000).optional().default(''),
  hasEquipmentLoan: booleanFromMultipart.optional().default(false),
  equipmentLoanNotes: z.string().trim().max(5000).optional().default(''),
  futureSuggestions: z.string().trim().max(5000).optional().default(''),
});

export const teachingCheckOutSchema = z.object({
  meetingNumber: z.coerce.number().int().positive('Nomor pertemuan minimal 1.'),
  topicTaught: z.string().trim().min(10, 'Materi praktikum minimal 10 karakter.').max(5000),
  studentsPresent: z.coerce.number().int().min(0, 'Jumlah mahasiswa minimal 0.').max(1000),
  labNotes: z.string().trim().max(5000).optional().default(''),
});

export function validateBody(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw result.error;
  return result.data;
}

export function validateScheduleTime(startTime, endTime) {
  if (!timeSchema.safeParse(startTime).success || !timeSchema.safeParse(endTime).success) {
    throw new HttpError(400, 'Format waktu harus HH:mm.', 'INVALID_TIME');
  }
  if (startTime >= endTime) throw new HttpError(400, 'Jam selesai harus setelah jam mulai.', 'INVALID_TIME_RANGE');
}
