import { Activity, ScheduleKind } from '../constants/labassist';

export type HistoryFilter = {
  kind: 'Semua' | ScheduleKind;
  month: string;
  year: string;
};

export type CheckOutDetails = {
  activityLog?: string;
  meetingNumber?: string;
  topic?: string;
  students?: string;
};

export function filterActivities(activities: Activity[], filter: HistoryFilter): Activity[] {
  return activities.filter((activity) => {
    const typeMatches = filter.kind === 'Semua' || activity.type === filter.kind;
    const monthMatches = filter.month === 'Semua' || activity.date.includes(`${filter.month.slice(0, 3)} `);
    const yearMatches = filter.year === 'Semua' || activity.date.endsWith(filter.year);
    return typeMatches && monthMatches && yearMatches;
  });
}

export function validateCheckOut(kind: ScheduleKind, details: CheckOutDetails): string | null {
  if (kind === 'Mengajar') {
    const meetingNumber = Number(details.meetingNumber);
    const students = Number(details.students);
    if (!Number.isInteger(meetingNumber) || meetingNumber < 1) {
      return 'Nomor pertemuan harus berupa angka minimal 1.';
    }
    if ((details.topic ?? '').trim().length < 10) {
      return 'Materi praktikum minimal 10 karakter.';
    }
    if (details.students === undefined || details.students.trim() === '' || !Number.isInteger(students) || students < 0) {
      return 'Jumlah mahasiswa harus berupa angka 0 atau lebih.';
    }
    return null;
  }

  if ((details.activityLog ?? '').trim().length < 10) {
    return 'Log kegiatan piket minimal 10 karakter.';
  }
  return null;
}
