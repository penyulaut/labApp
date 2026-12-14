import { describe, expect, it } from 'vitest';

import { resolveMediaUrl } from './config';
import {
  formatScheduleStatus,
  getInitials,
  mapLeaveTypeToApi,
  mapPicketChecklistToApi,
} from './types';

describe('API mapping helpers', () => {
  it('maps camelCase picket checklist to backend snake_case schema', () => {
    expect(
      mapPicketChecklistToApi({
        acAndProjectorOff: true,
        whiteboardClean: false,
        chairsAndTablesTidy: true,
        lightsOff: true,
        windowsAndDoorsLocked: false,
        roomSweptAndClean: true,
      }),
    ).toEqual({
      ac_projector_off: true,
      whiteboard_clean: false,
      chairs_tables_neat: true,
      lights_off: true,
      windows_doors_locked: false,
      room_swept: true,
    });
  });

  it('maps Indonesian leave labels to backend enum values', () => {
    expect(mapLeaveTypeToApi('Sakit')).toBe('sick');
    expect(mapLeaveTypeToApi('Izin Akademik')).toBe('academic');
    expect(mapLeaveTypeToApi('Lainnya')).toBe('other');
  });

  it('resolves relative backend media paths without duplicating /api', () => {
    const resolved = resolveMediaUrl('/api/media/attendance/picket/5/check-in');
    expect(resolved.endsWith('/api/media/attendance/picket/5/check-in')).toBe(true);
    expect(resolved.includes('/api/api/')).toBe(false);
    expect(resolveMediaUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
  });

  it('formats schedule status pills and user initials accurately', () => {
    expect(formatScheduleStatus({ status: 'scheduled', sessionStatus: null })).toEqual({
      label: 'Terjadwal',
      tone: 'amber',
    });
    expect(formatScheduleStatus({ status: 'scheduled', sessionStatus: 'in_progress' })).toEqual({
      label: 'Sudah masuk',
      tone: 'green',
    });
    expect(formatScheduleStatus({ status: 'completed', sessionStatus: 'completed' })).toEqual({
      label: 'Selesai',
      tone: 'gray',
    });
    expect(formatScheduleStatus({ status: 'excused', sessionStatus: null })).toEqual({
      label: 'Izin',
      tone: 'blue',
    });

    expect(getInitials('Aditya Nugraha')).toBe('AN');
    expect(getInitials('Koordinator')).toBe('KO');
  });
});
