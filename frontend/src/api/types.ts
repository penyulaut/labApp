import type { PicketChecklistItemId } from '@/domain/labassist';

export type UserRole = 'aslab' | 'admin';
export type UserStatus = 'pending' | 'active' | 'inactive';
export type PermissionKey =
  | 'manage_schedules'
  | 'manage_accounts'
  | 'manage_announcements'
  | 'manage_approvals'
  | 'manage_utilities'
  | 'view_utility_responses'
  | 'manage_settings'
  | 'manage_roles';
export type RolePreset =
  | 'superadmin'
  | 'aslab'
  | 'ketua'
  | 'wakil'
  | 'afo'
  | 'akademia'
  | 'custom';
export type BackendScheduleKind = 'picket' | 'teaching';
export type LeaveType = 'sick' | 'academic' | 'other';
export type PillTone = 'green' | 'amber' | 'gray' | 'blue';

export type User = {
  id: number;
  nim: string;
  name: string;
  email: string;
  phone: string;
  division: string;
  role: UserRole;
  status: UserStatus;
  isSuperAdmin?: boolean;
  rolePreset?: RolePreset;
  permissions?: PermissionKey[];
  avatarUrl?: string | null;
  createdAt: string;
};

export type AuthSession = {
  accessToken: string;
  refreshToken: string;
  user: User;
};

export type ApiSchedule = {
  id: string;
  assignmentId: string;
  kind: BackendScheduleKind;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  className: string | null;
  lecturer: string | null;
  semester: string | null;
  people: string;
  assistantIds: number[];
  status: 'scheduled' | 'completed' | 'missed' | 'excused' | string;
  sessionStatus: 'in_progress' | 'completed' | 'incomplete' | null;
  arrivalStatus: 'on_time' | 'late' | null;
};

export type DashboardStats = {
  picketHours: number;
  teachingSessions: number;
  lateCount: number;
  attendancePercent: number;
};

export type ApiAnnouncement = {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  author: string;
  role: UserRole | string;
  authorAvatarUrl?: string | null;
  commentCount?: number;
};

export type AnnouncementComment = {
  id: string;
  announcementId: string;
  userId: number;
  author: string;
  role: UserRole | string;
  avatarUrl?: string | null;
  content: string;
  createdAt: string;
};

export type UtilityFormKind = 'general' | 'technical_issue' | 'equipment_loan';

export type UtilityLink = {
  id: string;
  title: string;
  description: string;
  url: string;
  responseUrl?: string | null;
  formKind?: UtilityFormKind;
  category: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DashboardResponse = {
  today: string;
  schedules: ApiSchedule[];
  picketRoster?: {
    id: string;
    location: string;
    startTime: string;
    endTime: string;
    people: string;
  }[];
  stats: DashboardStats;
  announcements: ApiAnnouncement[];
  utilities?: UtilityLink[];
};

export type AssistantOption = {
  id: number;
  nim: string;
  name: string;
  email?: string;
  division: string;
  role?: UserRole | string;
  avatarUrl?: string | null;
};

export type PicketHoliday = {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  createdAt?: string;
};

export type CalendarDay = {
  date: string;
  dayNumber: number;
  inMonth: boolean;
  isToday: boolean;
  isPast: boolean;
  isHoliday?: boolean;
  holidayTitle?: string | null;
  source: 'attendance' | 'override' | 'template' | 'holiday' | 'empty';
  roomName: string;
  reason: string;
  isOverride: boolean;
  scheduleId: string | null;
  assignmentId: string | null;
  userId: number | null;
  userName: string | null;
  userEmail: string | null;
  userAvatarUrl: string | null;
  extraUsersCount: number;
  sessionStatus: 'in_progress' | 'completed' | 'incomplete' | null;
  arrivalStatus: 'on_time' | 'late' | null;
  assignmentStatus: string | null;
  hasAttendance: boolean;
  lockedReason: string | null;
};

export type WorkloadItem = {
  userId: number;
  name: string;
  email: string;
  division: string;
  role: UserRole | string;
  avatarUrl: string | null;
  shiftCount: number;
  hours: number;
};

export type CalendarResponse = {
  month: string;
  today: string;
  monthStart: string;
  monthEnd: string;
  gridStart: string;
  gridEnd: string;
  template: {
    roomName: string;
    startDate: string;
    memberOrder: number[];
  };
  holidays?: PicketHoliday[];
  days: CalendarDay[];
  workload: {
    totalWeekdays: number;
    holidayWeekdays?: number;
    assignedWeekdays: number;
    unassignedWeekdays: number;
    hoursPerShift: number;
    staffStats: WorkloadItem[];
  };
  staffOptions: AssistantOption[];
};

export type RotationPreviewSlot = {
  weekdayIndex: number;
  label: string;
  user: AssistantOption | null;
};

export type RotationTemplateResponse = {
  roomName: string;
  startDate: string;
  memberOrder: number[];
  members: AssistantOption[];
  availableStaff: AssistantOption[];
  previewWeek: RotationPreviewSlot[];
};

export type ApiPicketChecklist = {
  ac_projector_off: boolean;
  whiteboard_clean: boolean;
  chairs_tables_neat: boolean;
  lights_off: boolean;
  windows_doors_locked: boolean;
  room_swept: boolean;
};

export type AttendanceRecord = {
  id: string;
  kind: BackendScheduleKind;
  userName?: string;
  userNim?: string;
  title: string;
  detail: string;
  className: string | null;
  checkIn: string;
  checkOut: string | null;
  arrivalStatus: 'on_time' | 'late' | string;
  sessionStatus: 'in_progress' | 'completed' | 'incomplete' | string;
  topic: string | null;
  studentsPresent: number | null;
  closingChecklist: ApiPicketChecklist | null;
  notes: string | null;
  futureSuggestions: string | null;
  hasTechnicalIssue?: boolean;
  hasEquipmentLoan?: boolean;
  equipmentLoanNotes?: string | null;
  checkInPhotoUrl: string;
  cleanlinessPhotoUrl?: string | null;
  checkOutPhotoUrl: string | null;
};

export type LeaveRequestItem = {
  id: string;
  scheduleType: BackendScheduleKind;
  assignmentId: string;
  leaveType: LeaveType;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | string;
  createdAt: string;
};

export type AdminLeaveItem = LeaveRequestItem & {
  userId: number;
  name: string;
  proofPhotoUrl: string;
};

export type SwapRequestItem = {
  id: string;
  requesterId: number;
  substituteId: number;
  scheduleType: BackendScheduleKind;
  requesterAssignmentId: string;
  substituteAssignmentId: string | null;
  reason: string;
  status: 'pending_substitute' | 'pending_admin' | 'approved' | 'rejected' | string;
  createdAt: string;
  requesterName: string;
  substituteName: string;
};

export type AdminSettings = Record<
  string,
  {
    value: string;
    updatedAt: string;
  }
>;

export function mapPicketChecklistToApi(
  checklist: Record<PicketChecklistItemId, boolean>,
): ApiPicketChecklist {
  return {
    ac_projector_off: Boolean(checklist.acAndProjectorOff),
    whiteboard_clean: Boolean(checklist.whiteboardClean),
    chairs_tables_neat: Boolean(checklist.chairsAndTablesTidy),
    lights_off: Boolean(checklist.lightsOff),
    windows_doors_locked: Boolean(checklist.windowsAndDoorsLocked),
    room_swept: Boolean(checklist.roomSweptAndClean),
  };
}

export function mapLeaveTypeToApi(label: string): LeaveType {
  if (label === 'Sakit') return 'sick';
  if (label === 'Izin Akademik') return 'academic';
  return 'other';
}

export function formatLeaveTypeLabel(type: LeaveType | string): string {
  if (type === 'sick') return 'Sakit';
  if (type === 'academic') return 'Izin Akademik';
  return 'Lainnya';
}

export function formatScheduleStatus(schedule: Pick<ApiSchedule, 'status' | 'sessionStatus'>): {
  label: string;
  tone: PillTone;
} {
  if (schedule.sessionStatus === 'completed' || schedule.status === 'completed') {
    return { label: 'Selesai', tone: 'gray' };
  }
  if (schedule.sessionStatus === 'in_progress') {
    return { label: 'Sudah masuk', tone: 'green' };
  }
  if (schedule.status === 'excused') {
    return { label: 'Izin', tone: 'blue' };
  }
  if (schedule.status === 'missed' || schedule.sessionStatus === 'incomplete') {
    return { label: 'Terlewat', tone: 'amber' };
  }
  return { label: 'Terjadwal', tone: 'amber' };
}

export function formatSwapStatus(status: string): { label: string; tone: PillTone } {
  if (status === 'approved') return { label: 'Disetujui', tone: 'green' };
  if (status === 'pending_admin') return { label: 'Menunggu admin', tone: 'blue' };
  if (status === 'pending_substitute') return { label: 'Menunggu pengganti', tone: 'amber' };
  return { label: 'Ditolak', tone: 'gray' };
}

export function formatLeaveStatus(status: string): { label: string; tone: PillTone } {
  if (status === 'approved') return { label: 'Disetujui', tone: 'green' };
  if (status === 'pending') return { label: 'Menunggu persetujuan', tone: 'amber' };
  return { label: 'Ditolak', tone: 'gray' };
}

export function formatTimestampTime(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });
}

export function formatIsoDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
