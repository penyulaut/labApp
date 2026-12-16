import test from 'node:test';
import assert from 'node:assert/strict';
import { formatZodError } from '../src/errors.js';
import { registerSchema, picketCheckOutSchema } from '../src/validation.js';

test('formatZodError returns specific field messages for invalid registration input', () => {
  const res = registerSchema.safeParse({
    name: 'A',
    nim: '12',
    email: 'bukan-email',
    phone: '0812',
    division: 'T',
    password: '123',
  });
  assert.equal(res.success, false);
  const formatted = formatZodError(res.error);
  assert.match(formatted, /Nama lengkap minimal 2 karakter/i);
  assert.match(formatted, /NIM minimal 4 karakter/i);
  assert.match(formatted, /Format email tidak valid/i);
});

test('picketCheckOutSchema parses string booleans from multipart forms', () => {
  const parsed = picketCheckOutSchema.parse({
    activityLog: 'Merapikan laboratorium dan cek jaringan.',
    closingChecklist: JSON.stringify({
      ac_projector_off: true,
      whiteboard_clean: true,
      chairs_tables_neat: true,
      lights_off: true,
      windows_doors_locked: true,
      room_swept: true,
    }),
    hasTechnicalIssue: 'true',
    technicalIssueNotes: 'AC ruang 2 dinginnya kurang.',
    hasEquipmentLoan: 'false',
    equipmentLoanNotes: '',
    futureSuggestions: 'Tambah kabel HDMI cadangan.',
  });
  assert.equal(parsed.hasTechnicalIssue, true);
  assert.equal(parsed.hasEquipmentLoan, false);
});
