import { describe, expect, it } from 'vitest';

import { sampleActivities } from '../constants/labassist';
import {
  filterActivities,
  formatTime,
  getScheduleWeekday,
  sortSchedulesByCompletion,
  toDateKey,
  validateCheckOut,
} from './labassist';

describe('LabAssist demo behavior', () => {
  it('filters history by activity type, month, and year', () => {
    const result = filterActivities(sampleActivities, {
      kind: 'Mengajar',
      month: 'Februari',
      year: '2025',
    });

    expect(result).toHaveLength(2);
    expect(result.every((item) => item.type === 'Mengajar')).toBe(true);
  });

  it('returns no history when the selected month has no matching records', () => {
    expect(
      filterActivities(sampleActivities, { kind: 'Semua', month: 'Januari', year: '2025' }),
    ).toHaveLength(0);
  });

  it('keeps the selected local date and derives its weekday', () => {
    const selectedDate = new Date(2025, 1, 24);

    expect(toDateKey(selectedDate)).toBe('2025-02-24');
    expect(getScheduleWeekday(toDateKey(selectedDate))).toBe('Senin');
    expect(formatTime(new Date(2025, 1, 24, 7, 30))).toBe('07:30');
  });

  it('sorts unfinished schedules first and completed schedules last by date and time', () => {
    const schedules = [
      { id: 'done-later', date: '2025-03-02', startTime: '10:00', status: 'scheduled', sessionStatus: 'completed' },
      { id: 'upcoming-later', date: '2025-03-02', startTime: '10:00', status: 'scheduled', sessionStatus: null },
      { id: 'upcoming-first', date: '2025-03-01', startTime: '08:00', status: 'scheduled', sessionStatus: null },
    ];

    expect(sortSchedulesByCompletion(schedules).map(({ id }) => id)).toEqual([
      'upcoming-first',
      'upcoming-later',
      'done-later',
    ]);
  });

  it('requires a meaningful activity log before piket checkout', () => {
    expect(validateCheckOut('Piket', { activityLog: 'Beres' })).toBe(
      'Log kegiatan piket minimal 10 karakter.',
    );
    expect(validateCheckOut('Piket', { activityLog: 'Merapikan kabel LAN' })).toBeNull();
  });

  it('validates required teaching report values and accepts zero attendees', () => {
    expect(
      validateCheckOut('Mengajar', {
        meetingNumber: '0',
        topic: 'Basis data relasional',
        students: '0',
      }),
    ).toBe('Nomor pertemuan harus berupa angka minimal 1.');
    expect(
      validateCheckOut('Mengajar', {
        meetingNumber: '8',
        topic: 'Basis data relasional',
        students: '0',
      }),
    ).toBeNull();
  });
});
