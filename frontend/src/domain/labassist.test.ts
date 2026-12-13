import { describe, expect, it } from 'vitest';

import { sampleActivities } from '../constants/labassist';
import { filterActivities, validateCheckOut } from './labassist';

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
