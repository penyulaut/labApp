import type { PicketCheckOutReport } from '@/domain/labassist';

import { apiFetchBlob, apiRequest } from './client';
import { appendPhotoToFormData } from './photo-upload';
import {
  mapPicketChecklistToApi,
  type AdminLeaveItem,
  type AdminSettings,
  type AnnouncementComment,
  type ApiAnnouncement,
  type ApiSchedule,
  type AssistantOption,
  type AttendanceRecord,
  type AuthSession,
  type BackendScheduleKind,
  type CalendarResponse,
  type DashboardResponse,
  type LeaveRequestItem,
  type LeaveType,
  type PermissionKey,
  type PicketHoliday,
  type RolePreset,
  type RotationTemplateResponse,
  type SwapRequestItem,
  type User,
  type UtilityFormKind,
  type UtilityLink,
} from './types';

export const authApi = {
  login(input: { identity: string; password: string }) {
    return apiRequest<AuthSession>('/auth/login', {
      method: 'POST',
      body: input,
      auth: false,
    });
  },
  register(input: {
    name: string;
    nim: string;
    email: string;
    phone: string;
    division: string;
    password: string;
  }) {
    return apiRequest<{ id: string; message: string }>('/auth/register', {
      method: 'POST',
      body: input,
      auth: false,
    });
  },
  logout(refreshToken: string | null) {
    return apiRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
      body: refreshToken ? { refreshToken } : {},
    });
  },
  forgotPassword(email: string) {
    return apiRequest<{ message: string; resetToken?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: { email },
      auth: false,
    });
  },
  resetPassword(input: { token: string; password: string }) {
    return apiRequest<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: input,
      auth: false,
    });
  },
  me() {
    return apiRequest<User>('/me');
  },
  changePassword(input: { currentPassword: string; newPassword: string }) {
    return apiRequest<{ message: string }>('/me/password', {
      method: 'PATCH',
      body: input,
    });
  },
  async uploadAvatar(photoUri: string) {
    const formData = new FormData();
    await appendPhotoToFormData(formData, 'photo', photoUri);
    return apiRequest<User>('/me/avatar', {
      method: 'POST',
      formData,
    });
  },
  deleteAvatar() {
    return apiRequest<User>('/me/avatar', {
      method: 'DELETE',
    });
  },
};

export const dashboardApi = {
  get() {
    return apiRequest<DashboardResponse>('/dashboard');
  },
};

export type CreateSchedulePayload =
  | {
      kind: 'picket';
      date: string;
      roomName: string;
      assistantIds: number[];
    }
  | {
      kind: 'teaching';
      date: string;
      roomName: string;
      assistantIds: number[];
      courseName: string;
      className: string;
      startTime: string;
      endTime: string;
      lecturerName: string;
      semester: string;
    };

export const scheduleApi = {
  list(params?: { kind?: BackendScheduleKind; startDate?: string; endDate?: string }) {
    return apiRequest<ApiSchedule[]>('/schedules', { query: params });
  },
  getCalendar(month?: string) {
    return apiRequest<CalendarResponse>('/schedules/calendar', {
      query: month ? { month } : undefined,
    });
  },
  getRotationTemplate() {
    return apiRequest<RotationTemplateResponse>('/schedules/rotation-template');
  },
  updateRotationTemplate(payload: {
    roomName: string;
    startDate: string;
    memberOrder: number[];
  }) {
    return apiRequest<RotationTemplateResponse>('/schedules/rotation-template', {
      method: 'PUT',
      body: payload,
    });
  },
  overrideCalendarDay(date: string, payload: { userId: number | null; reason?: string }) {
    return apiRequest<{
      date: string;
      userId: number | null;
      reason: string;
      message: string;
    }>(`/schedules/calendar/${date}`, {
      method: 'PUT',
      body: payload,
    });
  },
  resetCalendarDay(date: string) {
    return apiRequest<{ date: string; message: string }>(
      `/schedules/calendar/${date}/override`,
      { method: 'DELETE' },
    );
  },
  listHolidays() {
    return apiRequest<PicketHoliday[]>('/schedules/holidays');
  },
  createHoliday(payload: { title: string; startDate: string; endDate?: string }) {
    return apiRequest<PicketHoliday>('/schedules/holidays', {
      method: 'POST',
      body: payload,
    });
  },
  deleteHoliday(id: string) {
    return apiRequest<{ message: string }>(`/schedules/holidays/${id}`, {
      method: 'DELETE',
    });
  },
  create(payload: CreateSchedulePayload) {
    return apiRequest<{ id: string; message: string }>('/schedules', {
      method: 'POST',
      body: payload,
    });
  },
  update(kind: BackendScheduleKind, id: string, payload: CreateSchedulePayload) {
    return apiRequest<{ id: string; message: string }>(`/schedules/${kind}/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },
  remove(kind: BackendScheduleKind, id: string) {
    return apiRequest<{ message: string; cleanupWarning?: string }>(`/schedules/${kind}/${id}`, {
      method: 'DELETE',
    });
  },
};

export const announcementApi = {
  list() {
    return apiRequest<ApiAnnouncement[]>('/announcements');
  },
  create(payload: { title: string; content: string }) {
    return apiRequest<{ id: string; title: string; content: string }>('/announcements', {
      method: 'POST',
      body: payload,
    });
  },
  remove(id: string) {
    return apiRequest<{ message: string }>(`/announcements/${id}`, {
      method: 'DELETE',
    });
  },
  listComments(id: string) {
    return apiRequest<AnnouncementComment[]>(`/announcements/${id}/comments`);
  },
  createComment(id: string, content: string) {
    return apiRequest<AnnouncementComment>(`/announcements/${id}/comments`, {
      method: 'POST',
      body: { content: content.trim() },
    });
  },
  deleteComment(id: string, commentId: string) {
    return apiRequest<{ message: string }>(`/announcements/${id}/comments/${commentId}`, {
      method: 'DELETE',
    });
  },
};

export const utilityApi = {
  list() {
    return apiRequest<UtilityLink[]>('/utilities');
  },
};

export const assistantApi = {
  list() {
    return apiRequest<AssistantOption[]>('/users/assistants');
  },
};

export const attendanceApi = {
  async checkIn(kind: BackendScheduleKind, scheduleId: string, photoUri: string) {
    const formData = new FormData();
    formData.append('scheduleId', scheduleId);
    await appendPhotoToFormData(formData, 'photo', photoUri);
    return apiRequest<{
      id: string;
      sessionStatus: string;
      arrivalStatus: string;
      idempotent?: boolean;
    }>(`/attendances/${kind}/check-in`, {
      method: 'POST',
      formData,
    });
  },
  async checkOutPicket(
    scheduleId: string,
    photoUri: string,
    cleanlinessPhotoUri: string,
    report: PicketCheckOutReport,
  ) {
    const formData = new FormData();
    formData.append('scheduleId', scheduleId);
    formData.append('activityLog', report.activityLog.trim());
    formData.append('closingChecklist', JSON.stringify(mapPicketChecklistToApi(report.checklist)));
    formData.append('hasTechnicalIssue', String(Boolean(report.hasTechnicalIssue)));
    formData.append('technicalIssueNotes', report.technicalIssues.trim());
    formData.append('hasEquipmentLoan', String(Boolean(report.hasEquipmentLoan)));
    formData.append('equipmentLoanNotes', report.equipmentLoanNotes.trim());
    formData.append('futureSuggestions', report.suggestions.trim());
    await appendPhotoToFormData(formData, 'photo', photoUri);
    await appendPhotoToFormData(formData, 'cleanlinessPhoto', cleanlinessPhotoUri);
    return apiRequest<{ id: string; sessionStatus: string; idempotent?: boolean }>(
      '/attendances/picket/check-out',
      {
        method: 'POST',
        formData,
      },
    );
  },
  async checkOutTeaching(
    scheduleId: string,
    photoUri: string,
    report: {
      meetingNumber: number;
      topicTaught: string;
      studentsPresent: number;
      labNotes: string;
    },
  ) {
    const formData = new FormData();
    formData.append('scheduleId', scheduleId);
    formData.append('meetingNumber', String(report.meetingNumber));
    formData.append('topicTaught', report.topicTaught.trim());
    formData.append('studentsPresent', String(report.studentsPresent));
    formData.append('labNotes', report.labNotes.trim());
    await appendPhotoToFormData(formData, 'photo', photoUri);
    return apiRequest<{ id: string; sessionStatus: string; idempotent?: boolean }>(
      '/attendances/teaching/check-out',
      {
        method: 'POST',
        formData,
      },
    );
  },
  list(params?: { kind?: BackendScheduleKind; month?: number; year?: number }) {
    return apiRequest<AttendanceRecord[]>('/attendances', { query: params });
  },
  stats() {
    return apiRequest<{
      picketHours: number;
      teachingSessions: number;
      lateCount: number;
      incompleteCount: number;
    }>('/stats');
  },
  downloadCsv(params?: { month?: number; year?: number }) {
    return apiFetchBlob('/reports/attendance.csv', params);
  },
};

export const pushApi = {
  getPublicKey() {
    return apiRequest<{ publicKey: string }>('/push/public-key');
  },
  subscribe(payload: { endpoint: string; keys: { p256dh: string; auth: string } }) {
    return apiRequest<{ subscribed: boolean }>('/push/subscribe', {
      method: 'POST',
      body: payload,
    });
  },
  unsubscribe(endpoint?: string) {
    return apiRequest<{ subscribed: boolean }>('/push/subscribe', {
      method: 'DELETE',
      query: endpoint ? { endpoint } : undefined,
    });
  },
  test() {
    return apiRequest<{ sent: number; removed: number }>('/push/test', {
      method: 'POST',
    });
  },
};

export const leaveApi = {
  list() {
    return apiRequest<LeaveRequestItem[]>('/leaves');
  },
  async create(input: {
    scheduleType: BackendScheduleKind;
    assignmentId: string;
    leaveType: LeaveType;
    reason: string;
    photoUri: string;
  }) {
    const formData = new FormData();
    formData.append('scheduleType', input.scheduleType);
    formData.append('assignmentId', input.assignmentId);
    formData.append('leaveType', input.leaveType);
    formData.append('reason', input.reason.trim());
    await appendPhotoToFormData(formData, 'photo', input.photoUri);
    return apiRequest<{ id: string; status: string }>('/leaves', {
      method: 'POST',
      formData,
    });
  },
};

export const swapApi = {
  list() {
    return apiRequest<SwapRequestItem[]>('/swaps');
  },
  create(input: {
    scheduleType: BackendScheduleKind;
    requesterAssignmentId: string;
    substituteId: number;
    reason: string;
  }) {
    return apiRequest<{ id: string; status: string }>('/swaps', {
      method: 'POST',
      body: {
        ...input,
        reason: input.reason.trim(),
      },
    });
  },
  substituteDecision(id: string, approve: boolean) {
    return apiRequest<{ status: string }>(`/swaps/${id}/substitute-decision`, {
      method: 'PATCH',
      body: { approve },
    });
  },
};

export const adminApi = {
  listUsers(status?: 'pending' | 'active' | 'inactive') {
    return apiRequest<User[]>('/admin/users', { query: { status } });
  },
  createUser(input: {
    name: string;
    nim: string;
    email: string;
    phone: string;
    division: string;
    status: User['status'];
    password: string;
  }) {
    return apiRequest<User>('/admin/users', { method: 'POST', body: input });
  },
  updateUser(id: number, input: {
    name: string;
    nim: string;
    email: string;
    phone: string;
    division: string;
    status: User['status'];
    password?: string;
  }) {
    return apiRequest<User>(`/admin/users/${id}`, { method: 'PATCH', body: input });
  },
  deleteUser(id: number) {
    return apiRequest<{ message: string }>(`/admin/users/${id}`, { method: 'DELETE' });
  },
  updateUserStatus(id: number, status: 'active' | 'inactive') {
    return apiRequest<{ status: string }>(`/admin/users/${id}/status`, {
      method: 'PATCH',
      body: { status },
    });
  },
  updateUserRole(
    id: number,
    payload: {
      rolePreset: Exclude<RolePreset, 'superadmin'>;
      permissions?: PermissionKey[];
    },
  ) {
    return apiRequest<User>(`/admin/users/${id}/role`, {
      method: 'PATCH',
      body: payload,
    });
  },
  listLeaves() {
    return apiRequest<AdminLeaveItem[]>('/admin/leaves');
  },
  decideLeave(id: string, approve: boolean) {
    return apiRequest<{ status: string }>(`/admin/leaves/${id}/decision`, {
      method: 'PATCH',
      body: { approve },
    });
  },
  listSwaps() {
    return apiRequest<SwapRequestItem[]>('/admin/swaps');
  },
  decideSwap(id: string, approve: boolean) {
    return apiRequest<{ status: string }>(`/admin/swaps/${id}/decision`, {
      method: 'PATCH',
      body: { approve },
    });
  },
  getSettings() {
    return apiRequest<AdminSettings>('/admin/settings');
  },
  updateSettings(payload: {
    picket_tolerance_minutes?: number;
    teaching_tolerance_minutes?: number;
    early_checkin_window_minutes?: number;
    reminder_before_minutes?: number;
  }) {
    return apiRequest<Record<string, number>>('/admin/settings', {
      method: 'PATCH',
      body: payload,
    });
  },
  listUtilities() {
    return apiRequest<UtilityLink[]>('/admin/utilities');
  },
  createUtility(input: {
    title: string;
    description?: string;
    url?: string;
    responseUrl?: string;
    formKind?: UtilityFormKind;
    category?: string;
    isActive?: boolean;
  }) {
    return apiRequest<UtilityLink>('/admin/utilities', {
      method: 'POST',
      body: input,
    });
  },
  updateUtility(
    id: string,
    input: {
      title?: string;
      description?: string;
      url?: string;
      responseUrl?: string;
      formKind?: UtilityFormKind;
      category?: string;
      isActive?: boolean;
    },
  ) {
    return apiRequest<UtilityLink>(`/admin/utilities/${id}`, {
      method: 'PATCH',
      body: input,
    });
  },
  reorderUtilities(orderedIds: string[]) {
    return apiRequest<{ message: string }>('/admin/utilities/reorder', {
      method: 'PATCH',
      body: { orderedIds },
    });
  },
  deleteUtility(id: string) {
    return apiRequest<{ message: string }>(`/admin/utilities/${id}`, {
      method: 'DELETE',
    });
  },
};
