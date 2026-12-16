const FIELD_LABELS = {
  name: 'Nama lengkap',
  nim: 'NIM',
  email: 'Email',
  phone: 'Nomor WhatsApp',
  division: 'Divisi',
  password: 'Password',
  currentPassword: 'Password saat ini',
  newPassword: 'Password baru',
  title: 'Judul',
  content: 'Isi',
  url: 'Link Forms',
  responseUrl: 'Link Response',
  roomName: 'Ruangan',
  startDate: 'Tanggal mulai',
  endDate: 'Tanggal selesai',
  date: 'Tanggal',
  reason: 'Alasan',
  activityLog: 'Log kegiatan piket',
  topicTaught: 'Materi praktikum',
  meetingNumber: 'Nomor pertemuan',
  studentsPresent: 'Jumlah mahasiswa hadir',
};

export function formatZodError(error) {
  const issues = Array.isArray(error?.issues) ? error.issues : [];
  if (!issues.length) {
    return 'Periksa kembali data yang dikirim.';
  }
  const messages = [];
  for (const issue of issues) {
    const rawKey = issue?.path?.length ? String(issue.path[0]) : '';
    const label = FIELD_LABELS[rawKey] || rawKey;
    const msg = String(issue?.message || '').trim();
    if (!msg || msg === 'Invalid input' || msg.startsWith('Invalid input:')) {
      if (issue?.code === 'too_small' && Number.isFinite(issue?.minimum)) {
        messages.push(`${label || 'Input'} minimal ${issue.minimum} karakter.`);
      } else if (issue?.code === 'too_big' && Number.isFinite(issue?.maximum)) {
        messages.push(`${label || 'Input'} maksimal ${issue.maximum} karakter.`);
      } else {
        messages.push(`${label || 'Data'} belum valid.`);
      }
      continue;
    }
    if (label && !msg.toLowerCase().includes(label.toLowerCase())) {
      messages.push(`${label}: ${msg}`);
    } else {
      messages.push(msg);
    }
  }
  return Array.from(new Set(messages)).slice(0, 3).join(' ');
}

export class HttpError extends Error {
  constructor(status, message, code = 'REQUEST_ERROR', details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

export function errorHandler(error, _req, res, _next) {
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Format JSON pada permintaan tidak valid.' } });
  }
  if (error?.code === '23505') {
    const context = `${error?.constraint || ''} ${error?.detail || ''}`.toLowerCase();
    let conflictMsg = 'Data sudah terdaftar.';
    if (context.includes('email')) conflictMsg = 'Email sudah terdaftar. Gunakan email lain atau masuk ke akun Anda.';
    else if (context.includes('nim')) conflictMsg = 'NIM sudah terdaftar. Gunakan NIM lain atau masuk ke akun Anda.';
    return res.status(409).json({ error: { code: 'CONFLICT', message: conflictMsg } });
  }
  if (error?.name === 'ZodError') {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: formatZodError(error), details: error.issues },
    });
  }
  if (error?.name === 'MulterError' || error?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: { code: 'INVALID_UPLOAD', message: 'Foto tidak valid atau melebihi 500 KB.' } });
  }
  if (error?.code === 'EMAIL_NOT_CONFIGURED') {
    return res.status(503).json({ error: { code: error.code, message: 'Layanan email belum dikonfigurasi oleh administrator.' } });
  }
  if (error?.code === 'DATABASE_NOT_CONFIGURED') {
    return res.status(503).json({ error: { code: error.code, message: 'Koneksi database belum dikonfigurasi oleh administrator.' } });
  }
  if (error?.status) {
    return res.status(error.status).json({
      error: { code: error.code || 'REQUEST_ERROR', message: error.message, ...(error.details ? { details: error.details } : {}) },
    });
  }
  if (error?.code?.startsWith('08') || ['28P01', '3D000', '57P01', '53300', 'ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND'].includes(error?.code)) {
    console.error('Database request failed:', error.code);
    return res.status(503).json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Database sedang tidak dapat diakses.' } });
  }
  console.error('Unhandled API error:', error);
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan pada server.' } });
}
