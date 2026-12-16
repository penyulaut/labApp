import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ApiError } from '@/api/client';
import { scheduleApi } from '@/api/endpoints';
import {
  AssistantOption,
  CalendarDay,
  CalendarResponse,
  getInitials,
  type PicketHoliday,
} from '@/api/types';
import { AuthenticatedImage } from '@/components/authenticated-image';
import { DateTimePickerModal } from '@/components/date-time-picker-modal';
import { AppButton, Divider, StatusPill, TextField } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';
import { formatScheduleDate, toDateKey } from '@/domain/labassist';
import { showAlert } from '@/utils/alert';

export type BadgePalette = {
  bg: string;
  border: string;
  text: string;
  bar: string;
  track: string;
};

const STAFF_PALETTES: BadgePalette[] = [
  { bg: '#FCE7F3', border: '#F9A8D4', text: '#9D174D', bar: '#F472B6', track: '#FCE7F3' },
  { bg: '#FEF3C7', border: '#FCD34D', text: '#92400E', bar: '#F59E0B', track: '#FEF3C7' },
  { bg: '#DCFCE7', border: '#86EFAC', text: '#166534', bar: '#34D399', track: '#DCFCE7' },
  { bg: '#E0F2FE', border: '#7DD3FC', text: '#075985', bar: '#38BDF8', track: '#E0F2FE' },
  { bg: '#EDE9FE', border: '#C4B5FD', text: '#5B21B6', bar: '#A78BFA', track: '#EDE9FE' },
  { bg: '#FFEDD5', border: '#FDBA74', text: '#9A3412', bar: '#FB923C', track: '#FFEDD5' },
];

export function getUserBadgeColors(userId: number | null | undefined): BadgePalette {
  if (!userId) {
    return {
      bg: '#F3F6FA',
      border: colors.line,
      text: colors.softMuted,
      bar: '#CBD5E1',
      track: '#F1F5F9',
    };
  }
  return STAFF_PALETTES[Math.abs(userId) % STAFF_PALETTES.length];
}

export function MiniAvatar({
  name,
  userId,
  avatarUrl,
  size = 22,
}: {
  name: string;
  userId: number | null | undefined;
  avatarUrl?: string | null;
  size?: number;
}) {
  const palette = getUserBadgeColors(userId);
  return (
    <View
      style={[
        styles.miniAvatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
      ]}>
      {avatarUrl ? (
        <AuthenticatedImage
          path={avatarUrl}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          contentFit="cover"
        />
      ) : (
        <Text style={[styles.miniAvatarText, { color: palette.text, fontSize: Math.max(8, Math.round(size * 0.4)) }]}>
          {getInitials(name)}
        </Text>
      )}
    </View>
  );
}

function parseIsoDateLocal(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 9, 0, 0);
}

export function DayAssignmentModal({
  day,
  staffOptions,
  isAdmin,
  currentUserId,
  onClose,
  onSaved,
  onOpenAttendance,
  onOpenSwap,
}: {
  day: CalendarDay | null;
  staffOptions: AssistantOption[];
  isAdmin: boolean;
  currentUserId: number | null | undefined;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  onOpenAttendance: (day: CalendarDay) => void;
  onOpenSwap: (day: CalendarDay) => void;
}) {
  return (
    <Modal visible={Boolean(day)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={onClose} />
        {day ? (
          <DayAssignmentModalBody
            key={day.date}
            day={day}
            staffOptions={staffOptions}
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            onClose={onClose}
            onSaved={onSaved}
            onOpenAttendance={onOpenAttendance}
            onOpenSwap={onOpenSwap}
          />
        ) : null}
      </View>
    </Modal>
  );
}

function DayAssignmentModalBody({
  day,
  staffOptions,
  isAdmin,
  currentUserId,
  onClose,
  onSaved,
  onOpenAttendance,
  onOpenSwap,
}: {
  day: CalendarDay;
  staffOptions: AssistantOption[];
  isAdmin: boolean;
  currentUserId: number | null | undefined;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  onOpenAttendance: (day: CalendarDay) => void;
  onOpenSwap: (day: CalendarDay) => void;
}) {
  const [selectedUserId, setSelectedUserId] = useState<number | null>(() => day.userId);
  const [reason, setReason] = useState(() => day.reason || '');
  const [search, setSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedStaff = useMemo(
    () => staffOptions.find((item) => item.id === selectedUserId) || null,
    [selectedUserId, staffOptions],
  );

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staffOptions;
    return staffOptions.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.nim.toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q) ||
        item.division.toLowerCase().includes(q),
    );
  }, [search, staffOptions]);

  const canEdit = isAdmin && !day.lockedReason;
  const isMyShift = Boolean(currentUserId && day.userId === currentUserId);
  const completed = day.sessionStatus === 'completed' || day.assignmentStatus === 'completed';
  const checkedIn = day.sessionStatus === 'in_progress';
  const canActOwnShift = Boolean(
    isMyShift && day.scheduleId && day.assignmentId && day.assignmentStatus === 'scheduled' && !completed,
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      await scheduleApi.overrideCalendarDay(day.date, {
        userId: selectedUserId,
        reason: reason.trim(),
      });
      await onSaved();
      onClose();
    } catch (err) {
      showAlert('Gagal menyimpan jadwal', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      await scheduleApi.resetCalendarDay(day.date);
      await onSaved();
      onClose();
    } catch (err) {
      showAlert('Gagal mereset jadwal', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  const statusTone = completed ? 'gray' : checkedIn ? 'green' : day.userId ? 'amber' : 'blue';
  const statusLabel = completed
    ? 'Selesai'
    : checkedIn
      ? 'Sedang piket'
      : day.assignmentStatus === 'excused'
        ? 'Izin'
        : day.userId
          ? day.isOverride
            ? 'Penyesuaian'
            : 'Sesuai template'
          : 'Kosong';

  return (
    <View style={styles.modalCard}>
      <View style={styles.modalHeader}>
        <View style={styles.modalTitleGroup}>
          <View style={styles.modalTitleRow}>
            <Text style={styles.modalIconText}>📅</Text>
            <Text style={styles.modalTitle}>{formatScheduleDate(day.date)}</Text>
          </View>
          <Text style={styles.modalSubtitle}>
            {canEdit
              ? 'Pilih 1 petugas piket untuk tanggal ini (07:30–17:00), atau kosongkan jika tidak ada piket.'
              : 'Detail jadwal piket laboratorium (07:30–17:00).'}
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeBtn}>
          <Text style={styles.closeBtnText}>✕</Text>
        </Pressable>
      </View>

      <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
        <View style={styles.dayMetaBox}>
          <View style={styles.dayMetaTop}>
            <Text style={styles.dayMetaTitle}>Piket Laboratorium · {day.roomName}</Text>
            <StatusPill label={statusLabel} tone={statusTone} />
          </View>
          <Text style={styles.dayMetaSub}>Jam kerja 07:30–17:00 WIB</Text>
        </View>

        {day.isHoliday ? (
          <View style={styles.holidayBanner}>
            <Text style={styles.lockIconText}>🏖️</Text>
            <Text style={styles.holidayBannerText}>
              Hari Libur Piket: {day.holidayTitle || 'Libur'} (rotasi otomatis dijeda)
            </Text>
          </View>
        ) : null}

        {day.lockedReason ? (
          <View style={styles.lockBanner}>
            <Text style={styles.lockIconText}>🔒</Text>
            <Text style={styles.lockBannerText}>{day.lockedReason}</Text>
          </View>
        ) : null}

        {canEdit ? (
          <View style={styles.selectorBlock}>
            <Text style={styles.fieldLabel}>Petugas piket</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setDropdownOpen((open) => !open)}
              style={styles.selectBox}>
              {selectedStaff ? (
                <View style={styles.selectedStaffRow}>
                  <MiniAvatar name={selectedStaff.name} userId={selectedStaff.id} avatarUrl={selectedStaff.avatarUrl} size={26} />
                  <View style={styles.staffCopy}>
                    <Text style={styles.staffName} numberOfLines={1}>
                      {selectedStaff.name}
                    </Text>
                    <Text style={styles.staffMeta} numberOfLines={1}>
                      {selectedStaff.email || selectedStaff.division}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={(event) => {
                      event.stopPropagation();
                      setSelectedUserId(null);
                    }}>
                    <Text style={styles.clearIconText}>✕</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.placeholderText}>Kosong (Tidak ada petugas piket)</Text>
              )}
              <Text style={styles.chevronText}>{dropdownOpen ? '▴' : '▾'}</Text>
            </Pressable>

            {dropdownOpen ? (
              <View style={styles.dropdownPanel}>
                <View style={styles.searchWrap}>
                  <Text style={styles.searchIconText}>🔍</Text>
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Cari nama, NIM, atau email..."
                    placeholderTextColor={colors.softMuted}
                    style={styles.searchInput}
                    autoCapitalize="none"
                  />
                </View>
                <ScrollView style={styles.dropdownList} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setSelectedUserId(null);
                      setDropdownOpen(false);
                    }}
                    style={[styles.dropdownItem, selectedUserId === null && styles.dropdownItemActive]}>
                    <Text style={styles.dropdownEmptyText}>Kosongkan tanggal ini (Libur / Tidak piket)</Text>
                    {selectedUserId === null ? (
                      <Text style={styles.checkMarkText}>✓</Text>
                    ) : null}
                  </Pressable>
                  {filteredStaff.map((staff) => {
                    const active = staff.id === selectedUserId;
                    return (
                      <Pressable
                        key={staff.id}
                        accessibilityRole="button"
                        onPress={() => {
                          setSelectedUserId(staff.id);
                          setDropdownOpen(false);
                        }}
                        style={[styles.dropdownItem, active && styles.dropdownItemActive]}>
                        <MiniAvatar name={staff.name} userId={staff.id} avatarUrl={staff.avatarUrl} size={22} />
                        <View style={styles.staffCopy}>
                          <Text style={styles.staffName} numberOfLines={1}>
                            {staff.name}
                          </Text>
                          <Text style={styles.staffMeta} numberOfLines={1}>
                            {staff.email || `NIM ${staff.nim}`}
                          </Text>
                        </View>
                        {active ? <Text style={styles.checkMarkText}>✓</Text> : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <TextField
              label="Alasan penyesuaian (opsional)"
              value={reason}
              onChangeText={setReason}
              placeholder="Contoh: Tukar dengan Asisten B / Libur"
            />
          </View>
        ) : (
          <View style={styles.readonlyPersonBox}>
            <Text style={styles.fieldLabel}>Petugas bertugas</Text>
            {day.userName ? (
              <View style={styles.readonlyPersonRow}>
                <MiniAvatar name={day.userName} userId={day.userId} avatarUrl={day.userAvatarUrl} size={30} />
                <View style={styles.staffCopy}>
                  <Text style={styles.staffName}>{day.userName}</Text>
                  <Text style={styles.staffMeta}>{day.userEmail || 'Asisten Laboratorium'}</Text>
                </View>
              </View>
            ) : (
              <Text style={styles.placeholderText}>Tidak ada petugas piket terjadwal.</Text>
            )}
            {day.reason ? (
              <Text style={styles.reasonNote}>Catatan admin: {day.reason}</Text>
            ) : null}
          </View>
        )}

        {canActOwnShift ? (
          <View style={styles.ownShiftActions}>
            <AppButton
              compact
              variant="outline"
              title="Ajukan tukar"
              disabled={checkedIn}
              onPress={() => {
                onClose();
                onOpenSwap(day);
              }}
            />
            <AppButton
              compact
              title={checkedIn ? 'Absen keluar' : 'Absensi'}
              onPress={() => {
                onClose();
                onOpenAttendance(day);
              }}
            />
          </View>
        ) : null}
      </ScrollView>

      <Divider />
      <View style={styles.modalFooter}>
        {canEdit && day.isOverride ? (
          <AppButton
            compact
            variant="outline"
            title="Reset template"
            disabled={saving}
            onPress={() => void handleReset()}
          />
        ) : null}
        <View style={styles.footerSpacer} />
        <AppButton compact variant="outline" title="Tutup" disabled={saving} onPress={onClose} />
        {canEdit ? (
          <AppButton
            compact
            title={saving ? 'Menyimpan...' : 'Simpan'}
            disabled={saving}
            onPress={() => void handleSave()}
          />
        ) : null}
      </View>
    </View>
  );
}

const WEEKDAY_NAMES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];

export function WeeklyTemplateModal({
  visible,
  calendar,
  isAdmin,
  activeFilterUserId,
  onSelectFilterUser,
  onClose,
  onSaved,
}: {
  visible: boolean;
  calendar: CalendarResponse | null;
  isAdmin: boolean;
  activeFilterUserId: number | null;
  onSelectFilterUser: (userId: number | null) => void;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  return (
    <Modal visible={visible && Boolean(calendar)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={onClose} />
        {visible && calendar ? (
          <WeeklyTemplateModalBody
            key={`${calendar.month}-${calendar.template.startDate}-${calendar.template.memberOrder.join(',')}`}
            calendar={calendar}
            isAdmin={isAdmin}
            activeFilterUserId={activeFilterUserId}
            onSelectFilterUser={onSelectFilterUser}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </View>
    </Modal>
  );
}

function WeeklyTemplateModalBody({
  calendar,
  isAdmin,
  activeFilterUserId,
  onSelectFilterUser,
  onClose,
  onSaved,
}: {
  calendar: CalendarResponse;
  isAdmin: boolean;
  activeFilterUserId: number | null;
  onSelectFilterUser: (userId: number | null) => void;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [roomName, setRoomName] = useState(() => calendar.template.roomName || 'Lab Komputer');
  const [startDate, setStartDate] = useState(() => calendar.template.startDate || calendar.today);
  const [memberOrder, setMemberOrder] = useState<number[]>(() => calendar.template.memberOrder || []);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const staffById = useMemo(() => {
    const map = new Map<number, AssistantOption>();
    for (const staff of calendar.staffOptions) {
      map.set(staff.id, staff);
    }
    return map;
  }, [calendar.staffOptions]);

  const orderedMembers = useMemo(
    () =>
      memberOrder
        .map((id) => staffById.get(id))
        .filter((item): item is AssistantOption => Boolean(item)),
    [memberOrder, staffById],
  );

  const remainingStaff = useMemo(
    () => calendar.staffOptions.filter((staff) => !memberOrder.includes(staff.id)),
    [calendar.staffOptions, memberOrder],
  );

  const moveMember = (index: number, delta: -1 | 1) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= memberOrder.length) return;
    setMemberOrder((current) => {
      const copy = [...current];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return copy;
    });
  };

  const removeMember = (id: number) => {
    setMemberOrder((current) => current.filter((item) => item !== id));
  };

  const addMember = (id: number) => {
    setMemberOrder((current) => (current.includes(id) ? current : [...current, id]));
  };

  const saveTemplate = async () => {
    if (!roomName.trim() || roomName.trim().length < 2) {
      showAlert('Ruangan belum valid', 'Masukkan nama ruangan piket minimal 2 karakter.');
      return;
    }
    setSaving(true);
    try {
      await scheduleApi.updateRotationTemplate({
        roomName: roomName.trim(),
        startDate,
        memberOrder,
      });
      await onSaved();
      onClose();
      showAlert('Template disimpan', 'Jadwal rotasi Senin–Jumat telah diperbarui.');
    } catch (err) {
      showAlert('Gagal menyimpan template', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  const maxHours = Math.max(
    1,
    ...calendar.workload.staffStats.map((item) => item.hours),
  );
  const totalMonthHours = Number(
    (calendar.workload.assignedWeekdays * calendar.workload.hoursPerShift).toFixed(1),
  );

  return (
    <View style={[styles.modalCard, styles.templateModalCard]}>
      <View style={styles.modalHeader}>
        <View style={styles.modalTitleGroup}>
          <View style={styles.modalTitleRow}>
            <Text style={styles.modalIconText}>📅</Text>
            <Text style={styles.modalTitle}>Weekly Template</Text>
          </View>
          <Text style={styles.modalSubtitle}>
            {isAdmin
              ? 'Rotasi berurutan Senin–Jumat (1 asisten/hari) dan berulang otomatis.'
              : 'Urutan rotasi piket mingguan (Senin–Jumat). Hanya dilihat oleh asisten.'}
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeBtn}>
          <Text style={styles.closeBtnText}>✕</Text>
        </Pressable>
      </View>

      <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalBody}>
        <View style={styles.previewStrip}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>Contoh Siklus 1 Pekan</Text>
            <Text style={styles.previewHours}>07:30–17:00</Text>
          </View>
          <View style={styles.previewGrid}>
            {WEEKDAY_NAMES.map((dayName, idx) => {
              const member = orderedMembers.length
                ? orderedMembers[idx % orderedMembers.length]
                : null;
              const palette = getUserBadgeColors(member?.id);
              return (
                <View
                  key={dayName}
                  style={[
                    styles.previewCell,
                    { backgroundColor: palette.bg, borderColor: palette.border },
                  ]}>
                  <Text style={styles.previewDayLabel}>{dayName.slice(0, 3).toUpperCase()}</Text>
                  {member ? (
                    <View style={styles.previewMemberRow}>
                      <MiniAvatar name={member.name} userId={member.id} avatarUrl={member.avatarUrl} size={18} />
                      <Text style={[styles.previewMemberName, { color: palette.text }]} numberOfLines={1}>
                        {member.name.split(' ')[0]}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.previewEmptyText}>Kosong</Text>
                  )}
                </View>
              );
            })}
          </View>
        </View>

        {isAdmin ? (
          <View style={styles.templateEditor}>
            <Text style={styles.sectionMiniHeader}>PENGATURAN URUTAN ROTASI</Text>
            <View style={styles.editorInputsRow}>
              <View style={styles.editorInputHalf}>
                <TextField
                  label="Ruangan piket"
                  value={roomName}
                  onChangeText={setRoomName}
                  placeholder="Lab Komputer"
                />
              </View>
              <View style={styles.editorInputHalf}>
                <Text style={styles.fieldLabel}>Tanggal mulai (#1)</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setDatePickerOpen(true)}
                  style={styles.dateButton}>
                  <Text style={styles.dateButtonIcon}>📅</Text>
                  <Text style={styles.dateButtonText}>{startDate}</Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.fieldLabel}>
              Urutan asisten ({orderedMembers.length} orang)
            </Text>
            {orderedMembers.length ? (
              <View style={styles.orderList}>
                {orderedMembers.map((member, index) => {
                  const palette = getUserBadgeColors(member.id);
                  return (
                    <View key={member.id} style={styles.orderRow}>
                      <View style={[styles.orderIndexPill, { backgroundColor: palette.bg, borderColor: palette.border }]}>
                        <Text style={[styles.orderIndexText, { color: palette.text }]}>#{index + 1}</Text>
                      </View>
                      <MiniAvatar name={member.name} userId={member.id} avatarUrl={member.avatarUrl} size={24} />
                      <View style={styles.staffCopy}>
                        <Text style={styles.staffName} numberOfLines={1}>{member.name}</Text>
                        <Text style={styles.staffMeta} numberOfLines={1}>{member.division}</Text>
                      </View>
                      <View style={styles.orderControls}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={index === 0}
                          onPress={() => moveMember(index, -1)}
                          style={[styles.iconSquareBtn, index === 0 && styles.iconBtnDisabled]}>
                          <Text style={styles.orderControlText}>↑</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={index === orderedMembers.length - 1}
                          onPress={() => moveMember(index, 1)}
                          style={[
                            styles.iconSquareBtn,
                            index === orderedMembers.length - 1 && styles.iconBtnDisabled,
                          ]}>
                          <Text style={styles.orderControlText}>↓</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => removeMember(member.id)}
                          style={styles.iconSquareBtn}>
                          <Text style={styles.orderRemoveText}>✕</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.placeholderText}>
                Belum ada urutan. Tambahkan asisten di bawah agar jadwal Senin–Jumat terisi otomatis.
              </Text>
            )}

            {remainingStaff.length ? (
              <View style={styles.addPoolWrap}>
                <Text style={styles.addPoolTitle}>+ Tambah asisten ke urutan</Text>
                <View style={styles.addPoolChips}>
                  {remainingStaff.map((staff) => (
                    <Pressable
                      key={staff.id}
                      accessibilityRole="button"
                      onPress={() => addMember(staff.id)}
                      style={styles.addPoolChip}>
                      <MiniAvatar name={staff.name} userId={staff.id} avatarUrl={staff.avatarUrl} size={18} />
                      <Text style={styles.addPoolChipText}>{staff.name}</Text>
                      <Text style={styles.addPoolPlusText}>+</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            <AppButton
              title={saving ? 'Menyimpan template...' : 'Simpan Weekly Template'}
              disabled={saving}
              onPress={() => void saveTemplate()}
            />
          </View>
        ) : null}

        <Divider />

        <View style={styles.workloadSection}>
          <View style={styles.workloadHeading}>
            <Text style={styles.sectionMiniHeader}>
              WORKLOAD BULAN INI · ketuk nama untuk filter kalender
            </Text>
          </View>

          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>TOTAL JAM / BULAN</Text>
              <Text style={styles.kpiValue}>{totalMonthHours} j</Text>
              <Text style={styles.kpiHint}>{calendar.workload.totalWeekdays} hari kerja</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>TERISI</Text>
              <Text style={styles.kpiValue}>
                {calendar.workload.assignedWeekdays}/{calendar.workload.totalWeekdays}
              </Text>
              <Text style={styles.kpiHint}>9,5 j / shift</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiLabel}>BELUM TERISI</Text>
              <Text
                style={[
                  styles.kpiValue,
                  {
                    color:
                      calendar.workload.unassignedWeekdays === 0
                        ? colors.greenDark
                        : colors.amber,
                  },
                ]}>
                {calendar.workload.unassignedWeekdays === 0
                  ? 'Full'
                  : `${calendar.workload.unassignedWeekdays} hr`}
              </Text>
              <Text style={styles.kpiHint}>Senin–Jumat</Text>
            </View>
          </View>

          <View style={styles.workloadTable}>
            {calendar.workload.staffStats.map((stat) => {
              const palette = getUserBadgeColors(stat.userId);
              const pct = stat.hours > 0 ? Math.max(8, Math.round((stat.hours / maxHours) * 100)) : 0;
              const isSelected = activeFilterUserId === stat.userId;
              return (
                <Pressable
                  key={stat.userId}
                  accessibilityRole="button"
                  onPress={() => {
                    onSelectFilterUser(isSelected ? null : stat.userId);
                    onClose();
                  }}
                  style={[styles.workloadRow, isSelected && styles.workloadRowActive]}>
                  <View style={styles.workloadStaffCol}>
                    <MiniAvatar name={stat.name} userId={stat.userId} avatarUrl={stat.avatarUrl} size={22} />
                    <View style={styles.staffCopy}>
                      <Text style={styles.staffName} numberOfLines={1}>{stat.name}</Text>
                      <Text style={styles.staffMeta}>
                        {stat.shiftCount} shift · {stat.hours} j
                      </Text>
                    </View>
                  </View>
                  <View style={styles.workloadBarCol}>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${pct}%`, backgroundColor: palette.bar },
                        ]}
                      />
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <DateTimePickerModal
        visible={datePickerOpen}
        value={parseIsoDateLocal(startDate)}
        mode="date"
        onDismiss={() => setDatePickerOpen(false)}
        onChange={(picked) => {
          setDatePickerOpen(false);
          setStartDate(toDateKey(picked));
        }}
      />
    </View>
  );
}

export function HolidayModal({
  visible,
  holidays,
  today,
  isAdmin,
  onClose,
  onSaved,
}: {
  visible: boolean;
  holidays: PicketHoliday[];
  today: string;
  isAdmin: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={onClose} />
        {visible ? (
          <HolidayModalBody
            key={`${today}-${holidays.length}`}
            holidays={holidays}
            today={today}
            isAdmin={isAdmin}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </View>
    </Modal>
  );
}

function HolidayModalBody({
  holidays,
  today,
  isAdmin,
  onClose,
  onSaved,
}: {
  holidays: PicketHoliday[];
  today: string;
  isAdmin: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(() => today);
  const [endDate, setEndDate] = useState(() => today);
  const [pickerTarget, setPickerTarget] = useState<'start' | 'end' | null>(null);
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    if (title.trim().length < 2) {
      showAlert('Nama libur belum diisi', 'Masukkan nama libur minimal 2 karakter (misal: Libur UTS / Libur Semester).');
      return;
    }
    if (endDate < startDate) {
      showAlert('Rentang tanggal tidak valid', 'Tanggal selesai harus sama atau setelah tanggal mulai.');
      return;
    }
    setSaving(true);
    try {
      await scheduleApi.createHoliday({
        title: title.trim(),
        startDate,
        endDate,
      });
      setTitle('');
      await onSaved();
      showAlert('Hari libur disimpan', 'Jadwal piket otomatis dijeda selama hari libur.');
    } catch (err) {
      showAlert('Gagal menyimpan hari libur', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (holiday: PicketHoliday) => {
    showAlert('Hapus hari libur?', `${holiday.title} akan dihapus dan jadwal piket dihitung ulang.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          try {
            await scheduleApi.deleteHoliday(holiday.id);
            await onSaved();
          } catch (err) {
            showAlert('Gagal menghapus hari libur', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.modalCard, styles.templateModalCard]}>
      <View style={styles.modalHeader}>
        <View style={styles.modalTitleGroup}>
          <View style={styles.modalTitleRow}>
            <Text style={styles.modalIconText}>🏖️</Text>
            <Text style={styles.modalTitle}>Hari Libur & Event Piket</Text>
          </View>
          <Text style={styles.modalSubtitle}>
            Libur satuan atau rentang tanggal (mis. UTS, UAS, libur semester). Urutan rotasi piket dijeda saat libur.
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeBtn}>
          <Text style={styles.closeBtnText}>✕</Text>
        </Pressable>
      </View>

      <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalBody}>
        {isAdmin ? (
          <View style={styles.templateEditor}>
            <TextField
              label="Nama hari libur / event"
              value={title}
              onChangeText={setTitle}
              placeholder="Contoh: Libur UTS / Libur Semester"
            />
            <View style={styles.editorInputsRow}>
              <View style={styles.editorInputHalf}>
                <Text style={styles.fieldLabel}>Mulai tanggal</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPickerTarget('start')}
                  style={styles.dateButton}>
                  <Text style={styles.dateButtonIcon}>📅</Text>
                  <Text style={styles.dateButtonText}>{startDate}</Text>
                </Pressable>
              </View>
              <View style={styles.editorInputHalf}>
                <Text style={styles.fieldLabel}>Sampai tanggal</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPickerTarget('end')}
                  style={styles.dateButton}>
                  <Text style={styles.dateButtonIcon}>📅</Text>
                  <Text style={styles.dateButtonText}>{endDate}</Text>
                </Pressable>
              </View>
            </View>
            <AppButton
              title={saving ? 'Menyimpan...' : 'Tambah Hari Libur'}
              disabled={saving}
              onPress={() => void handleAdd()}
            />
            <Divider />
          </View>
        ) : null}

        <Text style={styles.fieldLabel}>Daftar Hari Libur ({holidays.length})</Text>
        {holidays.length ? (
          <View style={styles.orderList}>
            {holidays.map((holiday) => (
              <View key={holiday.id} style={styles.orderRow}>
                <View style={styles.staffCopy}>
                  <Text style={styles.staffName}>{holiday.title}</Text>
                  <Text style={styles.staffMeta}>
                    {holiday.startDate === holiday.endDate
                      ? holiday.startDate
                      : `${holiday.startDate} s.d. ${holiday.endDate}`}
                  </Text>
                </View>
                {isAdmin ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={saving}
                    onPress={() => handleDelete(holiday)}
                    style={styles.iconSquareBtn}>
                    <Text style={styles.orderRemoveText}>✕</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.placeholderText}>Belum ada hari libur piket yang diatur.</Text>
        )}
      </ScrollView>

      <DateTimePickerModal
        visible={pickerTarget !== null}
        value={parseIsoDateLocal(pickerTarget === 'end' ? endDate : startDate)}
        mode="date"
        onDismiss={() => setPickerTarget(null)}
        onChange={(picked) => {
          const pickedStr = toDateKey(picked);
          if (pickerTarget === 'start') {
            setStartDate(pickedStr);
            if (endDate < pickedStr) setEndDate(pickedStr);
          } else {
            setEndDate(pickedStr);
          }
          setPickerTarget(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  miniAvatar: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
    flexShrink: 0,
  },
  miniAvatarText: {
    fontWeight: '800',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  backdropTap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  templateModalCard: {
    maxWidth: 540,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  modalTitleGroup: {
    flex: 1,
    gap: 4,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  modalTitle: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F6FA',
  },
  closeBtnText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '800',
  },
  modalIconText: {
    fontSize: 15,
  },
  lockIconText: {
    fontSize: 13,
  },
  clearIconText: {
    color: colors.softMuted,
    fontSize: 14,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
  chevronText: {
    color: colors.softMuted,
    fontSize: 13,
    fontWeight: '700',
  },
  searchIconText: {
    fontSize: 13,
  },
  checkMarkText: {
    color: colors.greenDark,
    fontSize: 14,
    fontWeight: '800',
  },
  dateButtonIcon: {
    fontSize: 13,
  },
  orderControlText: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  orderRemoveText: {
    color: colors.red,
    fontSize: 12,
    fontWeight: '800',
  },
  addPoolPlusText: {
    color: colors.greenDark,
    fontSize: 13,
    fontWeight: '800',
  },
  modalScroll: {
    flexShrink: 1,
  },
  modalBody: {
    padding: 16,
    gap: 14,
  },
  dayMetaBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FAFBFD',
    padding: 12,
    gap: 4,
  },
  dayMetaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  dayMetaTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  dayMetaSub: {
    color: colors.muted,
    fontSize: 11,
  },
  lockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F3D2A2',
    backgroundColor: colors.amberSoft,
    padding: 10,
  },
  lockBannerText: {
    flex: 1,
    color: colors.amber,
    fontSize: 12,
    fontWeight: '600',
  },
  holidayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C5D8F6',
    backgroundColor: colors.blueSoft,
    padding: 10,
  },
  holidayBannerText: {
    flex: 1,
    color: colors.blue,
    fontSize: 12,
    fontWeight: '600',
  },
  selectorBlock: {
    gap: 10,
  },
  fieldLabel: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  selectBox: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectedStaffRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  staffCopy: {
    flex: 1,
    minWidth: 0,
  },
  staffName: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  staffMeta: {
    color: colors.softMuted,
    fontSize: 11,
  },
  placeholderText: {
    flex: 1,
    color: colors.softMuted,
    fontSize: 12,
  },
  dropdownPanel: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: '#FAFBFD',
  },
  searchInput: {
    flex: 1,
    color: colors.ink,
    fontSize: 13,
    paddingVertical: 2,
  },
  dropdownList: {
    maxHeight: 210,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F5F8',
  },
  dropdownItemActive: {
    backgroundColor: '#F1F8F5',
  },
  dropdownEmptyText: {
    flex: 1,
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  readonlyPersonBox: {
    gap: 8,
  },
  readonlyPersonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 10,
    backgroundColor: '#FAFBFD',
  },
  reasonNote: {
    color: colors.muted,
    fontSize: 12,
    fontStyle: 'italic',
  },
  ownShiftActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FAFBFD',
  },
  footerSpacer: {
    flex: 1,
  },
  previewStrip: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FAFBFD',
    padding: 10,
    gap: 8,
  },
  previewHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewTitle: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  previewHours: {
    color: colors.softMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  previewGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  previewCell: {
    flex: 1,
    minWidth: 0,
    borderRadius: 9,
    borderWidth: 1,
    padding: 6,
    gap: 5,
  },
  previewDayLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '800',
  },
  previewMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  previewMemberName: {
    flex: 1,
    fontSize: 10,
    fontWeight: '700',
  },
  previewEmptyText: {
    color: colors.softMuted,
    fontSize: 10,
  },
  templateEditor: {
    gap: 10,
  },
  sectionMiniHeader: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  editorInputsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editorInputHalf: {
    flex: 1,
    gap: 6,
  },
  dateButton: {
    minHeight: 45,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
  },
  dateButtonText: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  orderList: {
    gap: 7,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FAFBFD',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  orderIndexPill: {
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  orderIndexText: {
    fontSize: 11,
    fontWeight: '800',
  },
  orderControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconSquareBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnDisabled: {
    opacity: 0.35,
  },
  addPoolWrap: {
    gap: 6,
  },
  addPoolTitle: {
    color: colors.greenDark,
    fontSize: 12,
    fontWeight: '700',
  },
  addPoolChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  addPoolChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#F4FAF7',
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  addPoolChipText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
  },
  workloadSection: {
    gap: 10,
  },
  workloadHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiBox: {
    flex: 1,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FAFBFD',
    padding: 9,
    gap: 2,
  },
  kpiLabel: {
    color: colors.softMuted,
    fontSize: 9,
    fontWeight: '800',
  },
  kpiValue: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  kpiHint: {
    color: colors.softMuted,
    fontSize: 10,
  },
  workloadTable: {
    gap: 7,
  },
  workloadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  workloadRowActive: {
    borderColor: colors.green,
    backgroundColor: '#F1F8F5',
  },
  workloadStaffCol: {
    flex: 1.15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  workloadBarCol: {
    flex: 0.85,
  },
  barTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: '#EFF3F8',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
});
