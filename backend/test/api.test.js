import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import {
  createAssistantSchema,
  updateAssistantSchema,
  schedulePayloadSchema,
  validateBody,
  validateScheduleTime,
  picketCheckOutSchema,
} from '../src/validation.js';

test('health endpoint reports API and timezone status without database access', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data, { status: 'ok', timezone: 'Asia/Jakarta' });
});

test('picket report requires the complete boolean checklist and a meaningful log', () => {
  const valid = {
    activityLog: 'Membersihkan area komputer dan merapikan kabel jaringan.',
    closingChecklist: {
      ac_projector_off: false,
      whiteboard_clean: true,
      chairs_tables_neat: true,
      lights_off: true,
      windows_doors_locked: false,
      room_swept: true,
    },
  };
  assert.equal(validateBody(picketCheckOutSchema, valid).closingChecklist.ac_projector_off, false);
  assert.throws(() => validateBody(picketCheckOutSchema, {
    ...valid,
    closingChecklist: { ...valid.closingChecklist, lights_off: 'yes' },
  }));
  assert.throws(() => validateBody(picketCheckOutSchema, { ...valid, activityLog: 'short' }));
});

test('teaching schedules reject invalid time ranges', () => {
  assert.throws(() => validateScheduleTime('13:00', '13:00'));
  assert.throws(() => validateScheduleTime('15:00', '14:00'));
  assert.doesNotThrow(() => validateScheduleTime('13:00', '15:30'));
});

test('schedule payload validation accepts editable picket and teaching fields', () => {
  const picket = validateBody(schedulePayloadSchema, {
    kind: 'picket',
    date: '2026-04-15',
    roomName: '  Lab Komputer  ',
    assistantIds: [1, 2],
  });
  assert.equal(picket.roomName, 'Lab Komputer');
  assert.deepEqual(picket.assistantIds, [1, 2]);

  assert.doesNotThrow(() => validateBody(schedulePayloadSchema, {
    kind: 'teaching',
    date: '2026-04-15',
    roomName: 'Lab Komputer',
    assistantIds: [1],
    courseName: 'Praktikum Basis Data',
    className: 'A',
    startTime: '13:00',
    endTime: '15:00',
    lecturerName: 'Dosen Lab',
    semester: 'Genap 2025/2026',
  }));
  assert.throws(() => validateBody(schedulePayloadSchema, {
    kind: 'teaching',
    date: '2026-04-15',
    roomName: 'Lab Komputer',
    assistantIds: [1],
  }));
});

test('admin assistant account payloads normalize email and never accept a role override', () => {
  const account = {
    name: '  Asisten Lab  ',
    nim: '12345678',
    email: '  STUDENT@EXAMPLE.COM ',
    phone: '08123456789',
    division: 'Jaringan',
    status: 'active',
    password: 'strongpass123',
  };
  const parsed = validateBody(createAssistantSchema, account);
  assert.equal(parsed.name, 'Asisten Lab');
  assert.equal(parsed.email, 'student@example.com');
  assert.throws(() => validateBody(createAssistantSchema, { ...account, role: 'admin' }));
  assert.throws(() => validateBody(updateAssistantSchema, { ...account, password: 'short' }));
});
