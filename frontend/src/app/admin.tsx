import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { adminApi, announcementApi, assistantApi, attendanceApi, scheduleApi } from '@/api/endpoints';
import { AuthenticatedImage } from '@/components/authenticated-image';
import { DateTimePickerModal } from '@/components/date-time-picker-modal';
import { RolePermissionModal } from '@/components/role-permission-modal';
import {
  formatLeaveTypeLabel,
  type AdminLeaveItem,
  type AdminSettings,
  type ApiAnnouncement,
  type ApiSchedule,
  type AssistantOption,
  type SwapRequestItem,
  type User,
  type UtilityFormKind,
  type UtilityLink,
  formatIsoDate,
} from '@/api/types';
import {
  AppButton,
  ChoiceChips,
  Page,
  Panel,
  ScreenHeading,
  TextField,
} from '@/components/labassist-ui';
import { colors, type ScheduleKind } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import { formatScheduleDate, formatTime, toDateKey } from '@/domain/labassist';
import {
  getPermissionShortLabel,
  getRoleBadgeLabel,
  getUserPermissions,
  hasAnyAdminAccess,
  hasPermission,
} from '@/domain/permissions';
import { showAlert } from '@/utils/alert';

type AdminTab =
  | 'Akun'
  | 'Asisten'
  | 'Tukar jadwal'
  | 'Izin'
  | 'Jadwal'
  | 'Pengumuman'
  | 'Utilitas'
  | 'Pengaturan';
type PickerTarget = 'date' | 'startTime' | 'endTime';
type AdminSettingKey =
  | 'picket_tolerance_minutes'
  | 'teaching_tolerance_minutes'
  | 'early_checkin_window_minutes'
  | 'reminder_before_minutes';
type AdminSettingDraft = Record<AdminSettingKey, string>;
type AssistantForm = {
  nim: string;
  name: string;
  email: string;
  phone: string;
  division: string;
  status: User['status'];
  password: string;
};

const EMPTY_ASSISTANT_FORM: AssistantForm = {
  nim: '',
  name: '',
  email: '',
  phone: '',
  division: '',
  status: 'active',
  password: '',
};

const DEFAULT_ADMIN_SETTINGS: AdminSettingDraft = {
  picket_tolerance_minutes: '15',
  teaching_tolerance_minutes: '15',
  early_checkin_window_minutes: '15',
  reminder_before_minutes: '30',
};

function toAdminSettingDraft(settings: AdminSettings): AdminSettingDraft {
  return {
    picket_tolerance_minutes:
      settings.picket_tolerance_minutes?.value ?? DEFAULT_ADMIN_SETTINGS.picket_tolerance_minutes,
    teaching_tolerance_minutes:
      settings.teaching_tolerance_minutes?.value ?? DEFAULT_ADMIN_SETTINGS.teaching_tolerance_minutes,
    early_checkin_window_minutes:
      settings.early_checkin_window_minutes?.value ??
      DEFAULT_ADMIN_SETTINGS.early_checkin_window_minutes,
    reminder_before_minutes:
      settings.reminder_before_minutes?.value ?? DEFAULT_ADMIN_SETTINGS.reminder_before_minutes,
  };
}

export default function AdminScreen() {
  const router = useRouter();
  const { user, dataVersion, bumpDataVersion, logout } = useLabAssist();
  const canManageAccounts = hasPermission(user, 'manage_accounts');
  const canManageRoles = hasPermission(user, 'manage_roles');
  const canManageApprovals = hasPermission(user, 'manage_approvals');
  const canManageSchedules = hasPermission(user, 'manage_schedules');
  const canManageAnnouncements = hasPermission(user, 'manage_announcements');
  const canManageUtilities = hasPermission(user, 'manage_utilities');
  const canViewUtilityResponses = hasPermission(user, 'view_utility_responses');
  const canManageSettings = hasPermission(user, 'manage_settings');
  const canAccessAdmin = hasAnyAdminAccess(user);

  const visibleTabs = useMemo<AdminTab[]>(() => {
    const list: AdminTab[] = [];
    if (canManageAccounts) list.push('Akun');
    if (canManageAccounts || canManageRoles) list.push('Asisten');
    if (canManageApprovals) list.push('Tukar jadwal', 'Izin');
    if (canManageSchedules) list.push('Jadwal');
    if (canManageAnnouncements) list.push('Pengumuman');
    if (canManageUtilities) list.push('Utilitas');
    if (canManageSettings) list.push('Pengaturan');
    return list;
  }, [
    canManageAccounts,
    canManageAnnouncements,
    canManageApprovals,
    canManageRoles,
    canManageSchedules,
    canManageSettings,
    canManageUtilities,
  ]);

  const [tab, setTab] = useState<AdminTab>('Akun');
  const activeTab = visibleTabs.includes(tab) ? tab : (visibleTabs[0] ?? 'Jadwal');
  const [roleModalTarget, setRoleModalTarget] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [pendingUsers, setPendingUsers] = useState<User[]>([]);
  const [managedAssistants, setManagedAssistants] = useState<User[]>([]);
  const [editingAssistant, setEditingAssistant] = useState<User | null>(null);
  const [assistantFormOpen, setAssistantFormOpen] = useState(false);
  const [assistantForm, setAssistantForm] = useState<AssistantForm>(EMPTY_ASSISTANT_FORM);
  const [swaps, setSwaps] = useState<SwapRequestItem[]>([]);
  const [leaves, setLeaves] = useState<AdminLeaveItem[]>([]);
  const [schedules, setSchedules] = useState<ApiSchedule[]>([]);
  const [assistants, setAssistants] = useState<AssistantOption[]>([]);
  const [announcements, setAnnouncements] = useState<ApiAnnouncement[]>([]);
  const [utilities, setUtilities] = useState<UtilityLink[]>([]);
  const [showUtilityForm, setShowUtilityForm] = useState(false);
  const [editingUtility, setEditingUtility] = useState<UtilityLink | null>(null);
  const [utilityTitle, setUtilityTitle] = useState('');
  const [utilityUrl, setUtilityUrl] = useState('');
  const [utilityResponseUrl, setUtilityResponseUrl] = useState('');
  const [utilityFormKind, setUtilityFormKind] = useState<UtilityFormKind>('general');
  const [utilityCategory, setUtilityCategory] = useState('Form');
  const [utilityDescription, setUtilityDescription] = useState('');
  const [savingUtility, setSavingUtility] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [settingValues, setSettingValues] = useState<AdminSettingDraft>(DEFAULT_ADMIN_SETTINGS);
  const [expandedLeavePhotoId, setExpandedLeavePhotoId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [showNewAnnouncement, setShowNewAnnouncement] = useState(false);
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementContent, setAnnouncementContent] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const [showNewSchedule, setShowNewSchedule] = useState(false);
  const [scheduleKind, setScheduleKind] = useState<ScheduleKind>('Piket');
  const [scheduleName, setScheduleName] = useState('');
  const [scheduleClass, setScheduleClass] = useState('');
  const [scheduleDate, setScheduleDate] = useState<Date | null>(null);
  const [scheduleStartTime, setScheduleStartTime] = useState<Date | null>(null);
  const [scheduleEndTime, setScheduleEndTime] = useState<Date | null>(null);
  const [scheduleRoom, setScheduleRoom] = useState('');
  const [scheduleLecturer, setScheduleLecturer] = useState('');
  const [selectedAssistantIds, setSelectedAssistantIds] = useState<number[]>([]);
  const [scheduleSemester, setScheduleSemester] = useState('');
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<ApiSchedule | null>(null);

  const loadAdminData = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }
    if (!silent) {
      setError('');
    }
    try {
      const [
        usersPending,
        assistantUsers,
        swapList,
        leaveList,
        scheduleList,
        assistantList,
        announcementList,
        utilityList,
        settings,
      ] = await Promise.all([
        canManageAccounts ? adminApi.listUsers('pending') : Promise.resolve<User[]>([]),
        canManageAccounts || canManageRoles ? adminApi.listUsers() : Promise.resolve<User[]>([]),
        canManageApprovals ? adminApi.listSwaps() : Promise.resolve<SwapRequestItem[]>([]),
        canManageApprovals ? adminApi.listLeaves() : Promise.resolve<AdminLeaveItem[]>([]),
        canManageSchedules ? scheduleApi.list() : Promise.resolve<ApiSchedule[]>([]),
        canManageSchedules ? assistantApi.list() : Promise.resolve<AssistantOption[]>([]),
        canManageAnnouncements
          ? announcementApi.list()
          : Promise.resolve<ApiAnnouncement[]>([]),
        canManageUtilities ? adminApi.listUtilities() : Promise.resolve<UtilityLink[]>([]),
        canManageSettings ? adminApi.getSettings() : Promise.resolve<AdminSettings>({}),
      ]);
      setPendingUsers(usersPending);
      setManagedAssistants(assistantUsers);
      setSwaps(swapList);
      setLeaves(leaveList);
      setSchedules(scheduleList);
      setAssistants(assistantList);
      setAnnouncements(announcementList);
      setUtilities(utilityList);
      setSettingValues(toAdminSettingDraft(settings));
    } catch (err) {
      if (!silent) {
        setError(err instanceof ApiError ? err.message : 'Gagal memuat data admin.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [
    canManageAccounts,
    canManageAnnouncements,
    canManageApprovals,
    canManageRoles,
    canManageSchedules,
    canManageSettings,
    canManageUtilities,
  ]);

  useFocusEffect(
    useCallback(() => {
      if (!user || !canAccessAdmin) return;
      void loadAdminData(false);
    }, [canAccessAdmin, loadAdminData, user]),
  );

  useEffect(() => {
    if (!user || !canAccessAdmin || dataVersion === 0) return;
    const timer = setTimeout(() => {
      void loadAdminData(false, true);
    }, 0);
    return () => clearTimeout(timer);
  }, [canAccessAdmin, dataVersion, loadAdminData, user]);

  const uniqueSchedules = useMemo(() => {
    const seen = new Set<string>();
    const targetKind = scheduleKind === 'Piket' ? 'picket' : 'teaching';
    return schedules.filter((item) => {
      if (item.kind !== targetKind) return false;
      const key = `${item.kind}-${item.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [scheduleKind, schedules]);

  const pickerValue =
    pickerTarget === 'date'
      ? scheduleDate ?? new Date()
      : pickerTarget === 'startTime'
        ? scheduleStartTime ?? new Date()
        : scheduleEndTime ?? new Date();

  const decideUser = async (id: number, approve: boolean) => {
    setBusyKey(`user-${id}`);
    try {
      await adminApi.updateUserStatus(id, approve ? 'active' : 'inactive');
      bumpDataVersion();
      await loadAdminData(true);
    } catch (err) {
      showAlert('Gagal memproses akun', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyKey(null);
    }
  };

  const startCreateAssistant = () => {
    setEditingAssistant(null);
    setAssistantForm(EMPTY_ASSISTANT_FORM);
    setAssistantFormOpen(true);
  };

  const startEditAssistant = (assistant: User) => {
    setEditingAssistant(assistant);
    setAssistantForm({
      nim: assistant.nim,
      name: assistant.name,
      email: assistant.email,
      phone: assistant.phone,
      division: assistant.division,
      status: assistant.status,
      password: '',
    });
    setAssistantFormOpen(true);
  };

  const saveAssistant = async () => {
    const input = {
      nim: assistantForm.nim.trim(),
      name: assistantForm.name.trim(),
      email: assistantForm.email.trim(),
      phone: assistantForm.phone.trim(),
      division: assistantForm.division.trim(),
      status: assistantForm.status,
    };
    if (Object.values(input).some((value) => !value)) {
      showAlert('Data belum lengkap', 'Lengkapi NIM, nama, email, telepon, divisi, dan status.');
      return;
    }
    if (!editingAssistant && assistantForm.password.trim().length < 8) {
      showAlert('Password belum valid', 'Password awal minimal 8 karakter.');
      return;
    }

    setBusyKey('assistant-form');
    try {
      if (editingAssistant) {
        const password = assistantForm.password.trim();
        await adminApi.updateUser(editingAssistant.id, {
          ...input,
          ...(password ? { password } : {}),
        });
      } else {
        await adminApi.createUser({ ...input, password: assistantForm.password.trim() });
      }
      setAssistantFormOpen(false);
      setEditingAssistant(null);
      setAssistantForm(EMPTY_ASSISTANT_FORM);
      bumpDataVersion();
      await loadAdminData(true);
      showAlert('Berhasil', editingAssistant ? 'Data asisten diperbarui.' : 'Akun asisten dibuat.');
    } catch (err) {
      showAlert('Gagal menyimpan asisten', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyKey(null);
    }
  };

  const removeAssistant = (assistant: User) => {
    showAlert(
      'Hapus akun asisten?',
      `${assistant.name} tidak dapat masuk lagi. Riwayat dan jadwal lama tetap disimpan.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            setBusyKey(`assistant-${assistant.id}`);
            try {
              await adminApi.deleteUser(assistant.id);
              bumpDataVersion();
              await loadAdminData(true);
            } catch (err) {
              showAlert('Gagal menghapus asisten', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
            } finally {
              setBusyKey(null);
            }
          },
        },
      ],
    );
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  const decideSwap = async (id: string, approve: boolean) => {
    setBusyKey(`swap-${id}`);
    try {
      await adminApi.decideSwap(id, approve);
      bumpDataVersion();
      await loadAdminData(true);
    } catch (err) {
      showAlert('Gagal memproses tukar jadwal', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyKey(null);
    }
  };

  const decideLeave = async (id: string, approve: boolean) => {
    setBusyKey(`leave-${id}`);
    try {
      await adminApi.decideLeave(id, approve);
      bumpDataVersion();
      await loadAdminData(true);
    } catch (err) {
      showAlert('Gagal memproses izin', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyKey(null);
    }
  };

  const createAnnouncement = async () => {
    const title = announcementTitle.trim();
    const content = announcementContent.trim();
    if (title.length < 3 || content.length < 5) {
      showAlert('Data belum lengkap', 'Judul minimal 3 karakter dan isi minimal 5 karakter.');
      return;
    }

    setBusyKey('announcement-create');
    let published = false;
    try {
      await announcementApi.create({ title, content });
      published = true;
      setAnnouncementTitle('');
      setAnnouncementContent('');
      setShowNewAnnouncement(false);
      setAnnouncements(await announcementApi.list());
      bumpDataVersion();
      showAlert('Berhasil', 'Pengumuman berhasil diterbitkan.');
    } catch (err) {
      showAlert(
        published ? 'Pengumuman sudah diterbitkan' : 'Gagal membuat pengumuman',
        published
          ? `Pengumuman tersimpan, tetapi daftar tidak dapat diperbarui. ${err instanceof ApiError ? err.message : 'Terjadi kesalahan.'}`
          : err instanceof ApiError
            ? err.message
            : 'Terjadi kesalahan.',
      );
    } finally {
      setBusyKey(null);
    }
  };

  const archiveAnnouncement = (item: ApiAnnouncement) => {
    showAlert('Arsipkan pengumuman?', `${item.title} tidak akan tampil lagi untuk asisten.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Arsipkan',
        onPress: async () => {
          setBusyKey(`announcement-${item.id}`);
          try {
            await announcementApi.remove(item.id);
            setAnnouncements((current) => current.filter((announcement) => announcement.id !== item.id));
            bumpDataVersion();
          } catch (err) {
            showAlert(
              'Gagal mengarsipkan pengumuman',
              err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
            );
          } finally {
            setBusyKey(null);
          }
        },
      },
    ]);
  };

  const saveSettings = async () => {
    const ranges: Record<AdminSettingKey, { min: number; max: number }> = {
      picket_tolerance_minutes: { min: 0, max: 180 },
      teaching_tolerance_minutes: { min: 0, max: 180 },
      early_checkin_window_minutes: { min: 0, max: 180 },
      reminder_before_minutes: { min: 0, max: 1440 },
    };
    const parsedValues: Record<AdminSettingKey, number> = {
      picket_tolerance_minutes: Number(settingValues.picket_tolerance_minutes),
      teaching_tolerance_minutes: Number(settingValues.teaching_tolerance_minutes),
      early_checkin_window_minutes: Number(settingValues.early_checkin_window_minutes),
      reminder_before_minutes: Number(settingValues.reminder_before_minutes),
    };

    const invalidSetting = (Object.keys(ranges) as AdminSettingKey[]).find((key) => {
      const value = parsedValues[key];
      return !Number.isInteger(value) || value < ranges[key].min || value > ranges[key].max;
    });
    if (invalidSetting) {
      showAlert(
        'Nilai pengaturan tidak valid',
        'Masukkan bilangan bulat sesuai batas yang tercantum pada setiap pengaturan.',
      );
      return;
    }

    setSavingSettings(true);
    try {
      await adminApi.updateSettings(parsedValues);
      setSettingValues({
        picket_tolerance_minutes: String(parsedValues.picket_tolerance_minutes),
        teaching_tolerance_minutes: String(parsedValues.teaching_tolerance_minutes),
        early_checkin_window_minutes: String(parsedValues.early_checkin_window_minutes),
        reminder_before_minutes: String(parsedValues.reminder_before_minutes),
      });
      bumpDataVersion();
      showAlert('Berhasil', 'Pengaturan absensi berhasil disimpan.');
    } catch (err) {
      showAlert(
        'Gagal menyimpan pengaturan',
        err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const resetUtilityForm = () => {
    setEditingUtility(null);
    setUtilityTitle('');
    setUtilityUrl('');
    setUtilityResponseUrl('');
    setUtilityFormKind('general');
    setUtilityCategory('Form');
    setUtilityDescription('');
    setShowUtilityForm(false);
  };

  const openEditUtility = (item: UtilityLink) => {
    setEditingUtility(item);
    setUtilityTitle(item.title);
    setUtilityUrl(item.url || '');
    setUtilityResponseUrl(item.responseUrl || '');
    setUtilityFormKind(item.formKind || 'general');
    setUtilityCategory(item.category || 'Form');
    setUtilityDescription(item.description || '');
    setShowUtilityForm(true);
  };

  const saveUtility = async () => {
    const cleanUrl = utilityUrl.trim();
    const cleanResponseUrl = utilityResponseUrl.trim();
    if (utilityTitle.trim().length < 2) {
      showAlert('Data belum valid', 'Judul form minimal 2 karakter.');
      return;
    }
    if (!cleanUrl && !(canViewUtilityResponses && cleanResponseUrl)) {
      showAlert(
        'Link belum diisi',
        'Isi minimal salah satu Link Forms atau Link Response.',
      );
      return;
    }
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      showAlert('URL Form tidak valid', 'Link Forms harus diawali http:// atau https://.');
      return;
    }
    if (canViewUtilityResponses && cleanResponseUrl && !/^https?:\/\//i.test(cleanResponseUrl)) {
      showAlert('URL Response tidak valid', 'Link Response harus diawali http:// atau https://.');
      return;
    }
    setSavingUtility(true);
    try {
      const payload = {
        title: utilityTitle.trim(),
        url: cleanUrl,
        ...(canViewUtilityResponses ? { responseUrl: cleanResponseUrl } : {}),
        formKind: utilityFormKind,
        category: utilityCategory.trim() || 'Form',
        description: utilityDescription.trim(),
      };
      if (editingUtility) {
        await adminApi.updateUtility(editingUtility.id, payload);
      } else {
        await adminApi.createUtility({ ...payload, isActive: true });
      }
      resetUtilityForm();
      bumpDataVersion();
      await loadAdminData(true);
      showAlert(
        'Berhasil',
        editingUtility ? 'Tautan utilitas diperbarui.' : 'Tautan utilitas ditambahkan.',
      );
    } catch (err) {
      showAlert(
        'Gagal menyimpan utilitas',
        err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
      );
    } finally {
      setSavingUtility(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const blob = await attendanceApi.downloadCsv();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = `labassist-attendance-${toDateKey(new Date()).slice(0, 7)}.csv`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(objectUrl);
      } else {
        showAlert('Ekspor tersedia di Web/PWA', 'Buka LabInfor melalui browser untuk mengunduh file CSV.');
      }
    } catch (err) {
      showAlert('Gagal ekspor CSV', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setExportingCsv(false);
    }
  };

  const moveUtility = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= utilities.length) return;
    const next = [...utilities];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    setUtilities(next);
    setBusyKey(`utility-reorder-${moved.id}`);
    try {
      await adminApi.reorderUtilities(next.map((item) => item.id));
      bumpDataVersion();
    } catch (err) {
      await loadAdminData(true);
      showAlert(
        'Gagal mengubah urutan',
        err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
      );
    } finally {
      setBusyKey(null);
    }
  };

  const toggleUtilityActive = async (item: UtilityLink) => {
    setBusyKey(`utility-toggle-${item.id}`);
    try {
      await adminApi.updateUtility(item.id, { isActive: !item.isActive });
      bumpDataVersion();
      await loadAdminData(true);
    } catch (err) {
      showAlert(
        'Gagal mengubah status tautan',
        err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
      );
    } finally {
      setBusyKey(null);
    }
  };

  const deleteUtility = (item: UtilityLink) => {
    showAlert('Hapus tautan utilitas?', `${item.title} akan dihapus permanen.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        onPress: async () => {
          setBusyKey(`utility-delete-${item.id}`);
          try {
            await adminApi.deleteUtility(item.id);
            if (editingUtility?.id === item.id) {
              resetUtilityForm();
            }
            bumpDataVersion();
            await loadAdminData(true);
          } catch (err) {
            showAlert(
              'Gagal menghapus utilitas',
              err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
            );
          } finally {
            setBusyKey(null);
          }
        },
      },
    ]);
  };

  const toggleAssistant = (id: number) => {
    setSelectedAssistantIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };

  const resetScheduleForm = () => {
    setScheduleName('');
    setScheduleClass('');
    setScheduleDate(null);
    setScheduleStartTime(null);
    setScheduleEndTime(null);
    setScheduleRoom('');
    setScheduleLecturer('');
    setSelectedAssistantIds([]);
    setScheduleSemester('');
    setEditingSchedule(null);
    setShowNewSchedule(false);
  };

  const editSchedule = (item: ApiSchedule) => {
    setEditingSchedule(item);
    setScheduleKind(item.kind === 'picket' ? 'Piket' : 'Mengajar');
    setScheduleName(item.kind === 'teaching' ? item.title : '');
    setScheduleClass(item.className ?? '');
    setScheduleDate(new Date(`${item.date}T12:00:00`));
    if (item.kind === 'teaching') {
      const [startHour, startMinute] = item.startTime.split(':').map(Number);
      const [endHour, endMinute] = item.endTime.split(':').map(Number);
      const startTime = new Date();
      startTime.setHours(startHour, startMinute, 0, 0);
      const endTime = new Date();
      endTime.setHours(endHour, endMinute, 0, 0);
      setScheduleStartTime(startTime);
      setScheduleEndTime(endTime);
    } else {
      setScheduleStartTime(null);
      setScheduleEndTime(null);
    }
    setScheduleRoom(item.location);
    setScheduleLecturer(item.lecturer ?? '');
    setSelectedAssistantIds(item.assistantIds ?? []);
    setScheduleSemester(item.semester ?? '');
    setShowNewSchedule(true);
  };

  const saveSchedule = async () => {
    if (!scheduleDate || !scheduleRoom.trim() || selectedAssistantIds.length === 0) {
      showAlert(
        'Data belum lengkap',
        scheduleKind === 'Piket'
          ? 'Pilih tanggal, isi ruang laboratorium, dan pilih minimal 1 asisten.'
          : 'Lengkapi tanggal, jam mulai & selesai, praktikum, kelas, ruang, dosen, tim asisten, dan semester.',
      );
      return;
    }

    const dateKey = toDateKey(scheduleDate);
    setSavingSchedule(true);
    try {
      if (scheduleKind === 'Piket') {
        const payload = {
          kind: 'picket',
          date: dateKey,
          roomName: scheduleRoom.trim(),
          assistantIds: selectedAssistantIds,
        } as const;
        if (editingSchedule) {
          await scheduleApi.update('picket', editingSchedule.id, payload);
        } else {
          await scheduleApi.create(payload);
        }
      } else {
        if (
          !scheduleName.trim() ||
          !scheduleClass.trim() ||
          !scheduleLecturer.trim() ||
          !scheduleSemester.trim() ||
          !scheduleStartTime ||
          !scheduleEndTime
        ) {
          showAlert(
            'Data belum lengkap',
            'Lengkapi jam mulai dan selesai, praktikum, kelas, dosen, dan semester.',
          );
          setSavingSchedule(false);
          return;
        }
        const startMinutes = scheduleStartTime.getHours() * 60 + scheduleStartTime.getMinutes();
        const endMinutes = scheduleEndTime.getHours() * 60 + scheduleEndTime.getMinutes();
        if (endMinutes <= startMinutes) {
          showAlert('Waktu tidak valid', 'Jam selesai harus setelah jam mulai.');
          setSavingSchedule(false);
          return;
        }
        const payload = {
          kind: 'teaching',
          date: dateKey,
          roomName: scheduleRoom.trim(),
          assistantIds: selectedAssistantIds,
          courseName: scheduleName.trim(),
          className: scheduleClass.trim(),
          startTime: formatTime(scheduleStartTime),
          endTime: formatTime(scheduleEndTime),
          lecturerName: scheduleLecturer.trim(),
          semester: scheduleSemester.trim(),
        } as const;
        if (editingSchedule) {
          await scheduleApi.update('teaching', editingSchedule.id, payload);
        } else {
          await scheduleApi.create(payload);
        }
      }

      const wasEditing = Boolean(editingSchedule);
      resetScheduleForm();
      bumpDataVersion();
      await loadAdminData(true);
      showAlert('Berhasil', wasEditing ? 'Jadwal berhasil diperbarui.' : 'Jadwal baru berhasil dibuat.');
    } catch (err) {
      showAlert(
        editingSchedule ? 'Gagal memperbarui jadwal' : 'Gagal membuat jadwal',
        err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
      );
    } finally {
      setSavingSchedule(false);
    }
  };

  const deleteSchedule = (item: ApiSchedule) => {
    showAlert(
      'Hapus permanen jadwal?',
      `${item.title} (${formatScheduleDate(item.date)}) beserta absensi, izin, dan tukar jadwal terkait akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus permanen',
          style: 'destructive',
          onPress: async () => {
            try {
              const result = await scheduleApi.remove(item.kind, item.id);
              if (editingSchedule?.id === item.id) resetScheduleForm();
              bumpDataVersion();
              await loadAdminData(true);
              showAlert('Jadwal dihapus', result.cleanupWarning ?? result.message);
            } catch (err) {
              showAlert('Gagal menghapus jadwal', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
            }
          },
        },
      ],
    );
  };

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadAdminData(true)}>
      <ScreenHeading
        eyebrow={`AKSES ${getRoleBadgeLabel(user).toUpperCase()}`}
        title="Administrasi Lab"
        subtitle="Kelola fitur laboratorium sesuai hak akses akun Anda."
        onBack={() => router.replace('/(tabs)')}
        action={<AppButton compact variant="outline" title="Keluar" onPress={() => void handleLogout()} />}
      />

      {error ? (
        <Panel style={styles.errorPanel}>
          <Text style={styles.errorText}>{error}</Text>
          <AppButton compact variant="outline" title="Coba lagi" onPress={() => void loadAdminData(false)} />
        </Panel>
      ) : null}

      <View style={styles.stats}>
        {canManageAccounts ? (
          <Metric label="Akun menunggu" value={String(pendingUsers.length)} />
        ) : null}
        {canManageApprovals ? (
          <>
            <Metric label="Tukar jadwal" value={String(swaps.length)} />
            <Metric label="Izin menunggu" value={String(leaves.length)} />
          </>
        ) : null}
        {canManageAccounts || canManageRoles ? (
          <Metric
            label="Asisten aktif"
            value={String(managedAssistants.filter((assistant) => assistant.status === 'active').length)}
          />
        ) : null}
        {canManageSchedules && !canManageAccounts && !canManageApprovals ? (
          <Metric label="Jadwal terdaftar" value={String(schedules.length)} />
        ) : null}
      </View>

      <View style={styles.tabs}>
        {visibleTabs.map((item) => (
          <Pressable
            key={item}
            onPress={() => setTab(item)}
            style={[styles.tab, activeTab === item && styles.tabSelected]}>
            <Text style={[styles.tabText, activeTab === item && styles.tabTextSelected]}>{item}</Text>
          </Pressable>
        ))}
      </View>

      <Panel style={styles.panel}>
        <Text style={styles.panelTitle}>
          {activeTab === 'Akun'
            ? 'Akun asisten baru'
            : activeTab === 'Asisten'
              ? 'Manajemen akun & hak akses'
              : activeTab === 'Tukar jadwal'
              ? 'Permintaan tukar jadwal'
              : activeTab === 'Izin'
                ? 'Permintaan izin / sakit'
                : activeTab === 'Jadwal'
                  ? 'Jadwal laboratorium'
                  : activeTab === 'Pengumuman'
                    ? 'Pengumuman laboratorium'
                    : activeTab === 'Utilitas'
                      ? 'Utilitas & Tautan Form'
                      : 'Pengaturan absensi'}
        </Text>

        {loading && !schedules.length && !pendingUsers.length && !managedAssistants.length && !swaps.length && !leaves.length ? (
          <ActivityIndicator color={colors.green} style={styles.loader} />
        ) : null}

        {activeTab === 'Akun' ? (
          pendingUsers.length ? (
            pendingUsers.map((item) => (
              <RequestCard
                key={item.id}
                title={item.name}
                detail={`NIM ${item.nim} · Divisi ${item.division} · ${item.email}`}
                disabled={busyKey === `user-${item.id}`}
                onDecision={(decision) => void decideUser(item.id, decision === 'Setujui')}
              />
            ))
          ) : (
            <Empty text="Tidak ada akun yang menunggu verifikasi." />
          )
        ) : null}

        {activeTab === 'Asisten' ? (
          <>
            {canManageAccounts ? (
              <AppButton
                title={assistantFormOpen ? 'Tutup form' : 'Tambah asisten'}
                variant="outline"
                onPress={() => {
                  if (assistantFormOpen) {
                    setAssistantFormOpen(false);
                    setEditingAssistant(null);
                  } else {
                    startCreateAssistant();
                  }
                }}
              />
            ) : null}
            {canManageAccounts && assistantFormOpen ? (
              <View style={styles.newScheduleForm}>
                <TextField
                  label="NIM"
                  value={assistantForm.nim}
                  onChangeText={(nim) => setAssistantForm((current) => ({ ...current, nim }))}
                  autoCapitalize="none"
                  placeholder="Nomor induk mahasiswa"
                />
                <TextField
                  label="Nama lengkap"
                  value={assistantForm.name}
                  onChangeText={(name) => setAssistantForm((current) => ({ ...current, name }))}
                  placeholder="Nama asisten"
                />
                <TextField
                  label="Email"
                  value={assistantForm.email}
                  onChangeText={(email) => setAssistantForm((current) => ({ ...current, email }))}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="nama@email.com"
                />
                <TextField
                  label="Nomor telepon"
                  value={assistantForm.phone}
                  onChangeText={(phone) => setAssistantForm((current) => ({ ...current, phone }))}
                  keyboardType="phone-pad"
                  placeholder="08xxxxxxxxxx"
                />
                <TextField
                  label="Divisi"
                  value={assistantForm.division}
                  onChangeText={(division) => setAssistantForm((current) => ({ ...current, division }))}
                  placeholder="Pemrograman"
                />
                <ChoiceChips
                  label="Status akun"
                  options={['Aktif', 'Menunggu', 'Nonaktif']}
                  selected={
                    assistantForm.status === 'active'
                      ? 'Aktif'
                      : assistantForm.status === 'pending'
                        ? 'Menunggu'
                        : 'Nonaktif'
                  }
                  onSelect={(value) => {
                    const status =
                      value === 'Aktif' ? 'active' : value === 'Menunggu' ? 'pending' : 'inactive';
                    setAssistantForm((current) => ({ ...current, status }));
                  }}
                />
                <TextField
                  label={editingAssistant ? 'Password baru (opsional)' : 'Password awal'}
                  value={assistantForm.password}
                  onChangeText={(password) => setAssistantForm((current) => ({ ...current, password }))}
                  secureTextEntry
                  autoCapitalize="none"
                  placeholder={editingAssistant ? 'Kosongkan jika tidak diubah' : 'Minimal 8 karakter'}
                />
                <View style={styles.actions}>
                  <AppButton
                    title={busyKey === 'assistant-form' ? 'Menyimpan...' : 'Simpan akun'}
                    disabled={busyKey === 'assistant-form'}
                    onPress={() => void saveAssistant()}
                  />
                  {editingAssistant ? (
                    <AppButton
                      compact
                      variant="outline"
                      title="Batal edit"
                      onPress={() => {
                        setAssistantFormOpen(false);
                        setEditingAssistant(null);
                      }}
                    />
                  ) : null}
                </View>
              </View>
            ) : null}
            {managedAssistants.length ? (
              managedAssistants.map((assistant) => {
                const roleLabel = getRoleBadgeLabel(assistant);
                const isPrivileged = Boolean(assistant.isSuperAdmin) || getUserPermissions(assistant).length > 0;
                const perms = getUserPermissions(assistant);
                return (
                  <View key={assistant.id} style={styles.request}>
                    <View style={styles.assistantRowHeader}>
                      <Text style={styles.requestTitle}>{assistant.name}</Text>
                      <View style={styles.assistantBadges}>
                        <View
                          style={[
                            styles.roleBadge,
                            isPrivileged && styles.roleBadgeAdmin,
                            assistant.isSuperAdmin && styles.roleBadgeSuper,
                          ]}>
                          <Text
                            style={[
                              styles.roleBadgeText,
                              isPrivileged && styles.roleBadgeTextAdmin,
                              assistant.isSuperAdmin && styles.roleBadgeTextSuper,
                            ]}>
                            {roleLabel}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.assistantStatus,
                            assistant.status === 'active' && styles.assistantStatusActive,
                            assistant.status === 'pending' && styles.assistantStatusPending,
                          ]}>
                          {assistant.status === 'active'
                            ? 'Aktif'
                            : assistant.status === 'pending'
                              ? 'Menunggu'
                              : 'Nonaktif'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.requestDetail}>
                      NIM {assistant.nim} · {assistant.division}
                    </Text>
                    <Text style={styles.requestDetail}>
                      {assistant.email} · {assistant.phone}
                    </Text>
                    {!assistant.isSuperAdmin && perms.length > 0 && perms.length < 7 ? (
                      <View style={styles.permTagsRow}>
                        {perms.map((perm) => (
                          <View key={perm} style={styles.permTag}>
                            <Text style={styles.permTagText}>{getPermissionShortLabel(perm)}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    <View style={styles.actions}>
                      {canManageAccounts && (!assistant.isSuperAdmin || Boolean(user?.isSuperAdmin)) ? (
                        <AppButton
                          compact
                          variant="outline"
                          title="Edit"
                          onPress={() => startEditAssistant(assistant)}
                        />
                      ) : null}
                      {canManageRoles &&
                      !assistant.isSuperAdmin &&
                      assistant.status === 'active' &&
                      assistant.id !== user?.id ? (
                        <AppButton
                          compact
                          variant="outline"
                          title="Atur Hak Akses"
                          onPress={() => setRoleModalTarget(assistant)}
                        />
                      ) : null}
                      {canManageAccounts && !assistant.isSuperAdmin && assistant.id !== user?.id ? (
                        <AppButton
                          compact
                          variant="danger"
                          title={busyKey === `assistant-${assistant.id}` ? 'Menghapus...' : 'Hapus'}
                          disabled={busyKey === `assistant-${assistant.id}`}
                          onPress={() => removeAssistant(assistant)}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })
            ) : (
              <Empty text="Belum ada akun asisten." />
            )}
          </>
        ) : null}

        {activeTab === 'Tukar jadwal' ? (
          swaps.length ? (
            swaps.map((item) => (
              <RequestCard
                key={item.id}
                title={`${item.requesterName} → ${item.substituteName}`}
                detail={`${item.scheduleType === 'picket' ? 'Piket' : 'Mengajar'} · ${item.reason}`}
                disabled={busyKey === `swap-${item.id}`}
                onDecision={(decision) => void decideSwap(item.id, decision === 'Setujui')}
              />
            ))
          ) : (
            <Empty text="Tidak ada permintaan tukar jadwal yang menunggu." />
          )
        ) : null}

        {activeTab === 'Izin' ? (
          leaves.length ? (
            leaves.map((item) => {
              const showPhoto = expandedLeavePhotoId === item.id;
              return (
                <View key={item.id} style={styles.request}>
                  <Text style={styles.requestTitle}>
                    {item.name} · {formatLeaveTypeLabel(item.leaveType)}
                  </Text>
                  <Text style={styles.requestDetail}>
                    {item.scheduleType === 'picket' ? 'Piket' : 'Mengajar'} · {item.reason}
                  </Text>
                  <Pressable
                    onPress={() => setExpandedLeavePhotoId(showPhoto ? null : item.id)}
                    style={styles.photoToggle}>
                    <Text style={styles.photoToggleText}>
                      {showPhoto ? 'Sembunyikan bukti foto' : 'Lihat bukti foto'}
                    </Text>
                  </Pressable>
                  {showPhoto ? (
                    <AuthenticatedImage
                      path={item.proofPhotoUrl}
                      style={styles.proofPhoto}
                      contentFit="cover"
                    />
                  ) : null}
                  <View style={styles.actions}>
                    <AppButton
                      compact
                      variant="danger"
                      title="Tolak"
                      disabled={busyKey === `leave-${item.id}`}
                      onPress={() => void decideLeave(item.id, false)}
                    />
                    <AppButton
                      compact
                      title="Setujui"
                      disabled={busyKey === `leave-${item.id}`}
                      onPress={() => void decideLeave(item.id, true)}
                    />
                  </View>
                </View>
              );
            })
          ) : (
            <Empty text="Tidak ada pengajuan izin yang menunggu." />
          )
        ) : null}

        {activeTab === 'Pengumuman' ? (
          <>
            <AppButton
              title={showNewAnnouncement ? 'Tutup form' : 'Buat pengumuman'}
              variant="outline"
              onPress={() => setShowNewAnnouncement((visible) => !visible)}
            />
            {showNewAnnouncement ? (
              <View style={styles.newScheduleForm}>
                <TextField
                  label="Judul pengumuman"
                  value={announcementTitle}
                  onChangeText={setAnnouncementTitle}
                  placeholder="Contoh: Jadwal pemeliharaan laboratorium"
                  maxLength={180}
                />
                <TextField
                  label="Isi pengumuman"
                  value={announcementContent}
                  onChangeText={setAnnouncementContent}
                  multiline
                  placeholder="Tulis informasi lengkap untuk asisten..."
                  maxLength={10000}
                />
                <AppButton
                  title={busyKey === 'announcement-create' ? 'Menerbitkan...' : 'Terbitkan'}
                  disabled={busyKey === 'announcement-create'}
                  onPress={() => void createAnnouncement()}
                />
              </View>
            ) : null}
            {announcements.length ? (
              announcements.map((item) => (
                <View key={item.id} style={styles.scheduleRow}>
                  <View style={styles.scheduleHeader}>
                    <Text style={styles.requestTitle}>{item.title}</Text>
                    <Pressable
                      disabled={busyKey === `announcement-${item.id}`}
                      onPress={() => archiveAnnouncement(item)}>
                      <Text style={styles.archiveLink}>
                        {busyKey === `announcement-${item.id}` ? 'Mengarsipkan...' : 'Arsipkan'}
                      </Text>
                    </Pressable>
                  </View>
                  <Text style={styles.requestDetail}>{item.content}</Text>
                  <Text style={styles.fixedHoursNote}>
                    {formatIsoDate(item.createdAt)} · {item.author}
                  </Text>
                </View>
              ))
            ) : (
              <Empty text="Belum ada pengumuman aktif." />
            )}
          </>
        ) : null}

        {activeTab === 'Pengaturan' ? (
          <View style={styles.newScheduleForm}>
            <Text style={styles.settingsDescription}>
              Atur batas waktu check-in dan toleransi keterlambatan. Nilai dihitung dalam menit.
            </Text>
            <TextField
              label="Check-in dibuka sebelum jadwal (0–180 menit)"
              value={settingValues.early_checkin_window_minutes}
              onChangeText={(value) =>
                setSettingValues((current) => ({ ...current, early_checkin_window_minutes: value }))
              }
              keyboardType="number-pad"
            />
            <TextField
              label="Toleransi terlambat piket (0–180 menit)"
              value={settingValues.picket_tolerance_minutes}
              onChangeText={(value) =>
                setSettingValues((current) => ({ ...current, picket_tolerance_minutes: value }))
              }
              keyboardType="number-pad"
            />
            <TextField
              label="Toleransi terlambat mengajar (0–180 menit)"
              value={settingValues.teaching_tolerance_minutes}
              onChangeText={(value) =>
                setSettingValues((current) => ({ ...current, teaching_tolerance_minutes: value }))
              }
              keyboardType="number-pad"
            />
            <TextField
              label="Pengingat sebelum jadwal (0–1440 menit)"
              value={settingValues.reminder_before_minutes}
              onChangeText={(value) =>
                setSettingValues((current) => ({ ...current, reminder_before_minutes: value }))
              }
              keyboardType="number-pad"
            />
            <Text style={styles.fixedHoursNote}>
              Nilai pengingat tersimpan sebagai konfigurasi; notifikasi otomatis belum diaktifkan.
            </Text>
            <AppButton
              title={savingSettings ? 'Menyimpan...' : 'Simpan pengaturan'}
              disabled={savingSettings}
              onPress={() => void saveSettings()}
            />
            <AppButton
              variant="outline"
              title={exportingCsv ? 'Mengunduh...' : 'Export Rekap Absensi (CSV)'}
              disabled={exportingCsv}
              onPress={() => void handleExportCsv()}
            />
          </View>
        ) : null}

        {activeTab === 'Utilitas' ? (
          <>
            <AppButton
              title={showUtilityForm ? 'Tutup form' : 'Tambah form / tautan'}
              variant="outline"
              onPress={() => {
                if (showUtilityForm) {
                  resetUtilityForm();
                } else {
                  setShowUtilityForm(true);
                }
              }}
            />
            {showUtilityForm ? (
              <View style={styles.newScheduleForm}>
                <TextField
                  label="Judul form / tautan"
                  value={utilityTitle}
                  onChangeText={setUtilityTitle}
                  placeholder="Contoh: Form Kendala Teknis Lab"
                />
                <ChoiceChips
                  label="Fungsi form (integrasi absensi piket)"
                  options={['Umum', 'Kendala Teknis', 'Peminjaman Alat']}
                  selected={
                    utilityFormKind === 'technical_issue'
                      ? 'Kendala Teknis'
                      : utilityFormKind === 'equipment_loan'
                        ? 'Peminjaman Alat'
                        : 'Umum'
                  }
                  onSelect={(val) =>
                    setUtilityFormKind(
                      val === 'Kendala Teknis'
                        ? 'technical_issue'
                        : val === 'Peminjaman Alat'
                          ? 'equipment_loan'
                          : 'general',
                    )
                  }
                />
                <TextField
                  label="Link Forms (opsional)"
                  value={utilityUrl}
                  onChangeText={setUtilityUrl}
                  autoCapitalize="none"
                  placeholder="https://forms.gle/... (kosongkan jika hanya link response)"
                />
                {canViewUtilityResponses ? (
                  <TextField
                    label="Link Response (opsional, khusus role Lihat Response)"
                    value={utilityResponseUrl}
                    onChangeText={setUtilityResponseUrl}
                    autoCapitalize="none"
                    placeholder="https://docs.google.com/spreadsheets/..."
                  />
                ) : null}
                <ChoiceChips
                  label="Kategori"
                  options={['Form', 'Dokumen', 'Portal', 'Lainnya']}
                  selected={utilityCategory}
                  onSelect={setUtilityCategory}
                />
                <TextField
                  label="Deskripsi singkat (opsional)"
                  value={utilityDescription}
                  onChangeText={setUtilityDescription}
                  multiline
                  placeholder="Keterangan singkat untuk asisten"
                />
                <AppButton
                  title={
                    savingUtility
                      ? 'Menyimpan...'
                      : editingUtility
                        ? 'Simpan perubahan'
                        : 'Tambah form / tautan'
                  }
                  disabled={savingUtility}
                  onPress={() => void saveUtility()}
                />
              </View>
            ) : null}

            {utilities.length ? (
              utilities.map((item, index) => (
                <View key={item.id} style={styles.scheduleRow}>
                  <View style={styles.scheduleHeader}>
                    <Text style={styles.scheduleKind}>
                      #{index + 1} · {item.category}
                      {item.formKind === 'technical_issue'
                        ? ' · Kendala Teknis'
                        : item.formKind === 'equipment_loan'
                          ? ' · Peminjaman Alat'
                          : ''}{' '}
                      · {item.isActive ? 'Aktif' : 'Nonaktif'}
                    </Text>
                    <View style={styles.scheduleActions}>
                      <Pressable
                        disabled={index === 0 || busyKey !== null}
                        onPress={() => void moveUtility(index, -1)}>
                        <Text
                          style={[
                            styles.editLink,
                            (index === 0 || busyKey !== null) && styles.disabledAction,
                          ]}>
                          ↑ Naik
                        </Text>
                      </Pressable>
                      <Pressable
                        disabled={index === utilities.length - 1 || busyKey !== null}
                        onPress={() => void moveUtility(index, 1)}>
                        <Text
                          style={[
                            styles.editLink,
                            (index === utilities.length - 1 || busyKey !== null) &&
                              styles.disabledAction,
                          ]}>
                          ↓ Turun
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                  <Text style={styles.requestTitle}>{item.title}</Text>
                  {item.url ? <Text style={styles.requestDetail}>Form: {item.url}</Text> : null}
                  {item.responseUrl ? (
                    <Text style={styles.requestDetail}>Response: {item.responseUrl}</Text>
                  ) : null}
                  {item.description ? (
                    <Text style={styles.requestDetail}>{item.description}</Text>
                  ) : null}
                  <View style={styles.actions}>
                    <AppButton
                      compact
                      variant="outline"
                      title="Edit"
                      onPress={() => openEditUtility(item)}
                    />
                    <AppButton
                      compact
                      variant="outline"
                      title={item.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      disabled={busyKey === `utility-toggle-${item.id}`}
                      onPress={() => void toggleUtilityActive(item)}
                    />
                    <AppButton
                      compact
                      variant="danger"
                      title="Hapus"
                      disabled={busyKey === `utility-delete-${item.id}`}
                      onPress={() => deleteUtility(item)}
                    />
                  </View>
                </View>
              ))
            ) : (
              <Empty text="Belum ada tautan utilitas atau form." />
            )}
          </>
        ) : null}

        {activeTab === 'Jadwal' ? (
          <>
            {editingSchedule ? (
              <Text style={styles.fixedHoursNote}>
                Mengubah jadwal {editingSchedule.kind === 'picket' ? 'piket' : 'mengajar'}.
              </Text>
            ) : (
              <ChoiceChips
                label="Jenis jadwal"
                options={['Piket', 'Mengajar']}
                selected={scheduleKind}
                onSelect={(value) => {
                  if (value === 'Piket' || value === 'Mengajar') setScheduleKind(value);
                }}
              />
            )}
            {uniqueSchedules.length ? (
              uniqueSchedules.map((item) => (
                <View key={`${item.kind}-${item.id}`} style={styles.scheduleRow}>
                  <View style={styles.scheduleHeader}>
                    <Text style={styles.scheduleKind}>
                      {item.kind === 'picket' ? 'Jadwal Piket' : 'Jadwal Mengajar'}
                    </Text>
                    <View style={styles.scheduleActions}>
                      <Pressable onPress={() => editSchedule(item)}>
                        <Text style={styles.editLink}>Ubah</Text>
                      </Pressable>
                      <Pressable onPress={() => deleteSchedule(item)}>
                        <Text style={styles.archiveLink}>Hapus</Text>
                      </Pressable>
                    </View>
                  </View>
                  <Text style={styles.requestTitle}>
                    {item.title}
                    {item.className ? ` · ${item.className}` : ''}
                  </Text>
                  <Text style={styles.requestDetail}>
                    {formatScheduleDate(item.date)} · {item.startTime}–{item.endTime} · {item.location}
                    {item.lecturer ? ` · Dosen: ${item.lecturer}` : ''}
                    {` · Asisten: ${item.people || '-'}`}
                  </Text>
                </View>
              ))
            ) : (
              <Empty text={`Belum ada jadwal ${scheduleKind.toLowerCase()}.`} />
            )}

            <AppButton
              title={showNewSchedule ? 'Tutup form' : 'Tambah jadwal'}
              variant="outline"
              onPress={() => {
                if (showNewSchedule) {
                  resetScheduleForm();
                } else {
                  setShowNewSchedule(true);
                }
              }}
            />
            {showNewSchedule ? (
              <View style={styles.newScheduleForm}>
                {scheduleKind === 'Piket' ? (
                  <>
                    <PickerField
                      label="Tanggal piket"
                      value={scheduleDate ? formatScheduleDate(toDateKey(scheduleDate)) : ''}
                      placeholder="Pilih tanggal"
                      onPress={() => setPickerTarget('date')}
                    />
                    <Text style={styles.fixedHoursNote}>
                      Piket berlangsung penuh setiap hari, pukul 07:30–17:00.
                    </Text>
                    <View style={styles.timeFieldsRow}>
                      <StaticTimeField label="Jam mulai" value="07:30" />
                      <StaticTimeField label="Jam selesai" value="17:00" />
                    </View>
                    <TextField
                      label="Ruang laboratorium"
                      value={scheduleRoom}
                      onChangeText={setScheduleRoom}
                      placeholder="Lab Jaringan Komputer"
                    />
                  </>
                ) : (
                  <>
                    <TextField
                      label="Nama mata kuliah / praktikum"
                      value={scheduleName}
                      onChangeText={setScheduleName}
                      placeholder="Praktikum Basis Data"
                    />
                    <TextField
                      label="Kelas"
                      value={scheduleClass}
                      onChangeText={setScheduleClass}
                      placeholder="Kelas A"
                    />
                    <PickerField
                      label="Tanggal mengajar"
                      value={scheduleDate ? formatScheduleDate(toDateKey(scheduleDate)) : ''}
                      placeholder="Pilih tanggal"
                      onPress={() => setPickerTarget('date')}
                    />
                    <View style={styles.timeFieldsRow}>
                      <PickerField
                        label="Jam mulai"
                        value={scheduleStartTime ? formatTime(scheduleStartTime) : ''}
                        placeholder="Pilih jam"
                        onPress={() => setPickerTarget('startTime')}
                      />
                      <PickerField
                        label="Jam selesai"
                        value={scheduleEndTime ? formatTime(scheduleEndTime) : ''}
                        placeholder="Pilih jam"
                        onPress={() => setPickerTarget('endTime')}
                      />
                    </View>
                    <TextField
                      label="Ruang laboratorium"
                      value={scheduleRoom}
                      onChangeText={setScheduleRoom}
                      placeholder="Lab Pemrograman 2"
                    />
                    <TextField
                      label="Dosen pengampu"
                      value={scheduleLecturer}
                      onChangeText={setScheduleLecturer}
                      placeholder="Nama dosen"
                    />
                    <TextField
                      label="Semester"
                      value={scheduleSemester}
                      onChangeText={setScheduleSemester}
                      placeholder="Contoh: Ganjil 2026/2027"
                    />
                  </>
                )}

                <View style={styles.assistantField}>
                  <Text style={styles.assistantLabel}>
                    Asisten bertugas ({selectedAssistantIds.length} dipilih)
                  </Text>
                  {assistants.length ? (
                    <View style={styles.assistantChips}>
                      {assistants.map((assistant) => {
                        const selected = selectedAssistantIds.includes(assistant.id);
                        return (
                          <Pressable
                            key={assistant.id}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            onPress={() => toggleAssistant(assistant.id)}
                            style={[styles.choiceChip, selected && styles.choiceChipSelected]}>
                            <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
                              {assistant.name} ({assistant.division})
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={styles.fixedHoursNote}>Belum ada asisten aktif yang terdaftar.</Text>
                  )}
                </View>

                <AppButton
                  title={
                    savingSchedule
                      ? 'Menyimpan...'
                      : editingSchedule
                        ? 'Simpan perubahan'
                        : 'Simpan jadwal'
                  }
                  disabled={savingSchedule}
                  onPress={() => void saveSchedule()}
                />
              </View>
            ) : null}
          </>
        ) : null}
      </Panel>

      <DateTimePickerModal
        visible={pickerTarget !== null}
        value={pickerValue}
        mode={pickerTarget === 'date' ? 'date' : 'time'}
        onDismiss={() => setPickerTarget(null)}
        onChange={(value) => {
          if (pickerTarget === 'date') setScheduleDate(value);
          if (pickerTarget === 'startTime') setScheduleStartTime(value);
          if (pickerTarget === 'endTime') setScheduleEndTime(value);
          setPickerTarget(null);
        }}
      />

      <RolePermissionModal
        target={roleModalTarget}
        onClose={() => setRoleModalTarget(null)}
        onSaved={async () => {
          bumpDataVersion();
          await loadAdminData(true);
        }}
      />
    </Page>
  );
}

function PickerField({
  label,
  value,
  placeholder,
  onPress,
}: {
  label: string;
  value: string;
  placeholder: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.pickerField}>
      <Text style={styles.pickerLabel}>{label}</Text>
      <Text style={[styles.pickerValue, !value && styles.pickerPlaceholder]}>
        {value || placeholder}
      </Text>
    </Pressable>
  );
}

function StaticTimeField({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.pickerField}>
      <Text style={styles.pickerLabel}>{label}</Text>
      <Text style={styles.pickerValue}>{value}</Text>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function RequestCard({
  title,
  detail,
  disabled,
  onDecision,
}: {
  title: string;
  detail: string;
  disabled?: boolean;
  onDecision: (decision: string) => void;
}) {
  return (
    <View style={styles.request}>
      <Text style={styles.requestTitle}>{title}</Text>
      <Text style={styles.requestDetail}>{detail}</Text>
      <View style={styles.actions}>
        <AppButton
          compact
          variant="danger"
          title="Tolak"
          disabled={disabled}
          onPress={() => onDecision('Tolak')}
        />
        <AppButton
          compact
          title="Setujui"
          disabled={disabled}
          onPress={() => onDecision('Setujui')}
        />
      </View>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return <Text style={styles.empty}>{text}</Text>;
}

const styles = StyleSheet.create({
  errorPanel: { gap: 10, borderColor: '#F0DCD9', backgroundColor: colors.redSoft },
  errorText: { color: colors.red, fontSize: 12 },
  loader: { paddingVertical: 20 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { width: '48%', gap: 5, padding: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: '#FFFFFF' },
  metricValue: { color: colors.ink, fontSize: 20, fontWeight: '800' },
  metricLabel: { color: colors.muted, fontSize: 10 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tab: { paddingHorizontal: 10, paddingVertical: 9, borderRadius: 9, backgroundColor: '#EFF2F5' },
  tabSelected: { backgroundColor: colors.greenSoft },
  tabText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  tabTextSelected: { color: colors.greenDark },
  panel: { gap: 12 },
  settingsDescription: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  panelTitle: { marginBottom: 2, color: '#28354A', fontSize: 16, fontWeight: '800' },
  request: { paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line, gap: 6 },
  requestTitle: { color: '#48566B', fontSize: 12, fontWeight: '700' },
  requestDetail: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  assistantRowHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  assistantBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  roleBadge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#F3F6FA',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  roleBadgeAdmin: {
    borderColor: '#D6CCF7',
    backgroundColor: colors.purpleSoft,
  },
  roleBadgeSuper: {
    borderColor: '#CBE6D8',
    backgroundColor: colors.greenSoft,
  },
  roleBadgeText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  roleBadgeTextAdmin: { color: colors.purple },
  roleBadgeTextSuper: { color: colors.greenDark },
  permTagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 },
  permTag: {
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#CBE6D8',
    backgroundColor: '#F4FAF7',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  permTagText: { color: colors.greenDark, fontSize: 10, fontWeight: '700' },
  assistantStatus: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  assistantStatusActive: { color: colors.greenDark },
  assistantStatusPending: { color: '#A56A0A' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  photoToggle: { alignSelf: 'flex-start', paddingVertical: 4 },
  photoToggleText: { color: colors.greenDark, fontSize: 11, fontWeight: '700' },
  proofPhoto: { width: '100%', height: 190, borderRadius: 10, backgroundColor: '#EEF2F4' },
  empty: { paddingVertical: 15, color: colors.muted, fontSize: 12, textAlign: 'center' },
  scheduleRow: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line, gap: 5 },
  scheduleHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  scheduleActions: { flexDirection: 'row', gap: 12 },
  scheduleKind: { color: colors.greenDark, fontSize: 10, fontWeight: '700' },
  editLink: { color: colors.greenDark, fontSize: 11, fontWeight: '700' },
  disabledAction: { color: colors.softMuted },
  archiveLink: { color: colors.red, fontSize: 11, fontWeight: '700' },
  newScheduleForm: { gap: 12, paddingTop: 12 },
  timeFieldsRow: { flexDirection: 'row', gap: 10 },
  pickerField: {
    flex: 1,
    minHeight: 62,
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E3E8EE',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  pickerLabel: { color: '#536176', fontSize: 12, fontWeight: '700' },
  pickerValue: { color: colors.ink, fontSize: 14 },
  pickerPlaceholder: { color: colors.softMuted },
  fixedHoursNote: { color: colors.muted, fontSize: 11 },
  assistantField: { gap: 7 },
  assistantLabel: { color: '#536176', fontSize: 12, fontWeight: '700' },
  assistantChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  choiceChipSelected: { borderColor: '#B7DFD1', backgroundColor: colors.greenSoft },
  choiceText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  choiceTextSelected: { color: colors.greenDark },
});
