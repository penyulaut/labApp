import type { Activity, ScheduleKind } from '../constants/labassist';

function parseScheduleDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function getScheduleWeekday(date: string): string {
  return parseScheduleDate(date).toLocaleDateString('id-ID', { weekday: 'long' });
}

export function formatScheduleDate(date: string): string {
  return parseScheduleDate(date).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getScheduleDateBadge(date: string): { day: string; month: string } {
  const parsedDate = parseScheduleDate(date);
  return {
    day: String(parsedDate.getDate()),
    month: parsedDate.toLocaleDateString('id-ID', { month: 'short' }).replace('.', ''),
  };
}

export function sortSchedulesByCompletion<
  T extends { date: string; startTime: string; status: string; sessionStatus: string | null },
>(schedules: T[]): T[] {
  return [...schedules].sort((a, b) => {
    const aCompleted = a.status === 'completed' || a.sessionStatus === 'completed';
    const bCompleted = b.status === 'completed' || b.sessionStatus === 'completed';
    if (aCompleted !== bCompleted) return aCompleted ? 1 : -1;
    return `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`);
  });
}

export const picketCheckOutChecklist = [
  { id: 'acAndProjectorOff', label: 'AC, Proyektor sudah mati' },
  { id: 'whiteboardClean', label: 'Papan tulis sudah bersih' },
  { id: 'chairsAndTablesTidy', label: 'Kursi dan meja sudah rapih' },
  { id: 'lightsOff', label: 'Lampu sudah dimatikan' },
  { id: 'windowsAndDoorsLocked', label: 'Jendela dan Pintu sudah terkunci' },
  { id: 'roomSweptAndClean', label: 'Ruangan sudah bersih dan disapu' },
] as const;

export type PicketChecklistItemId = (typeof picketCheckOutChecklist)[number]['id'];

export type PicketCheckOutReport = {
  activityLog: string;
  checklist: Record<PicketChecklistItemId, boolean>;
  hasTechnicalIssue: boolean;
  technicalIssues: string;
  hasEquipmentLoan: boolean;
  equipmentLoanNotes: string;
  suggestions: string;
};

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
