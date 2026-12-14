import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError, getAccessToken } from '@/api/client';
import { resolveMediaUrl } from '@/api/config';
import { adminApi, assistantApi, scheduleApi } from '@/api/endpoints';
import {
  formatLeaveTypeLabel,
  type AdminLeaveItem,
  type ApiSchedule,
  type AssistantOption,
  type SwapRequestItem,
  type User,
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

type AdminTab = 'Akun' | 'Tukar jadwal' | 'Izin' | 'Jadwal';
type PickerTarget = 'date' | 'startTime' | 'endTime';

export default function AdminScreen() {
  const router = useRouter();
  const { user, accessToken, bumpDataVersion } = useLabAssist();
  const [tab, setTab] = useState<AdminTab>('Akun');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [pendingUsers, setPendingUsers] = useState<User[]>([]);
  const [activeAssistantsCount, setActiveAssistantsCount] = useState(0);
  const [swaps, setSwaps] = useState<SwapRequestItem[]>([]);
  const [leaves, setLeaves] = useState<AdminLeaveItem[]>([]);
  const [schedules, setSchedules] = useState<ApiSchedule[]>([]);
  const [assistants, setAssistants] = useState<AssistantOption[]>([]);
  const [expandedLeavePhotoId, setExpandedLeavePhotoId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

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

  const loadAdminData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const [usersPending, swapList, leaveList, scheduleList, assistantList] =
        await Promise.all([
          adminApi.listUsers('pending'),
          adminApi.listSwaps(),
          adminApi.listLeaves(),
          scheduleApi.list(),
          assistantApi.list(),
        ]);
      setPendingUsers(usersPending);
      setSwaps(swapList);
      setLeaves(leaveList);
      setSchedules(scheduleList);
      setAssistants(assistantList);
      setActiveAssistantsCount(assistantList.length);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat data admin.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user || user.role !== 'admin') return;
      void loadAdminData(false);
    }, [loadAdminData, user]),
  );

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
      Alert.alert('Gagal memproses akun', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyKey(null);
    }
  };

  const decideSwap = async (id: string, approve: boolean) => {
    setBusyKey(`swap-${id}`);
    try {
      await adminApi.decideSwap(id, approve);
      bumpDataVersion();
      await loadAdminData(true);
    } catch (err) {
      Alert.alert('Gagal memproses tukar jadwal', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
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
      Alert.alert('Gagal memproses izin', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyKey(null);
    }
  };

  const toggleAssistant = (id: number) => {
    setSelectedAssistantIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };

  const addSchedule = async () => {
    if (!scheduleDate || !scheduleRoom.trim() || selectedAssistantIds.length === 0) {
      Alert.alert(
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
        await scheduleApi.create({
          kind: 'picket',
          date: dateKey,
          roomName: scheduleRoom.trim(),
          assistantIds: selectedAssistantIds,
        });
      } else {
        if (
          !scheduleName.trim() ||
          !scheduleClass.trim() ||
          !scheduleLecturer.trim() ||
          !scheduleSemester.trim() ||
          !scheduleStartTime ||
          !scheduleEndTime
        ) {
          Alert.alert(
            'Data belum lengkap',
            'Lengkapi jam mulai dan selesai, praktikum, kelas, dosen, dan semester.',
          );
          setSavingSchedule(false);
          return;
        }
        const startMinutes = scheduleStartTime.getHours() * 60 + scheduleStartTime.getMinutes();
        const endMinutes = scheduleEndTime.getHours() * 60 + scheduleEndTime.getMinutes();
        if (endMinutes <= startMinutes) {
          Alert.alert('Waktu tidak valid', 'Jam selesai harus setelah jam mulai.');
          setSavingSchedule(false);
          return;
        }
        await scheduleApi.create({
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
        });
      }

      setScheduleName('');
      setScheduleClass('');
      setScheduleDate(null);
      setScheduleStartTime(null);
      setScheduleEndTime(null);
      setScheduleRoom('');
      setScheduleLecturer('');
      setSelectedAssistantIds([]);
      setScheduleSemester('');
      setShowNewSchedule(false);
      bumpDataVersion();
      await loadAdminData(true);
      Alert.alert('Berhasil', 'Jadwal baru berhasil dibuat.');
    } catch (err) {
      Alert.alert('Gagal membuat jadwal', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const archiveSchedule = (item: ApiSchedule) => {
    Alert.alert('Arsipkan jadwal?', `${item.title} (${formatScheduleDate(item.date)})`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Arsipkan',
        onPress: async () => {
          try {
            await scheduleApi.remove(item.kind, item.id);
            bumpDataVersion();
            await loadAdminData(true);
          } catch (err) {
            Alert.alert('Gagal mengarsipkan', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
          }
        },
      },
    ]);
  };

  const token = getAccessToken() || accessToken;
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : undefined;

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadAdminData(true)}>
      <ScreenHeading
        eyebrow="AKSES KOORDINATOR"
        title="Administrasi Lab"
        subtitle="Tinjau permintaan asisten dan kelola jadwal laboratorium."
        onBack={() => router.back()}
      />

      {error ? (
        <Panel style={styles.errorPanel}>
          <Text style={styles.errorText}>{error}</Text>
          <AppButton compact variant="outline" title="Coba lagi" onPress={() => void loadAdminData(false)} />
        </Panel>
      ) : null}

      <View style={styles.stats}>
        <Metric label="Akun menunggu" value={String(pendingUsers.length)} />
        <Metric label="Tukar jadwal" value={String(swaps.length)} />
        <Metric label="Izin menunggu" value={String(leaves.length)} />
        <Metric label="Asisten aktif" value={String(activeAssistantsCount)} />
      </View>

      <View style={styles.tabs}>
        {(['Akun', 'Tukar jadwal', 'Izin', 'Jadwal'] as AdminTab[]).map((item) => (
          <Pressable
            key={item}
            onPress={() => setTab(item)}
            style={[styles.tab, tab === item && styles.tabSelected]}>
            <Text style={[styles.tabText, tab === item && styles.tabTextSelected]}>{item}</Text>
          </Pressable>
        ))}
      </View>

      <Panel style={styles.panel}>
        <Text style={styles.panelTitle}>
          {tab === 'Akun'
            ? 'Akun asisten baru'
            : tab === 'Tukar jadwal'
              ? 'Permintaan tukar jadwal'
              : tab === 'Izin'
                ? 'Permintaan izin / sakit'
                : 'Jadwal laboratorium'}
        </Text>

        {loading && !schedules.length && !pendingUsers.length && !swaps.length && !leaves.length ? (
          <ActivityIndicator color={colors.green} style={styles.loader} />
        ) : null}

        {tab === 'Akun' ? (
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

        {tab === 'Tukar jadwal' ? (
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

        {tab === 'Izin' ? (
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
                    <Image
                      source={{
                        uri: resolveMediaUrl(item.proofPhotoUrl),
                        headers: authHeaders,
                      }}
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

        {tab === 'Jadwal' ? (
          <>
            <ChoiceChips
              label="Jenis jadwal"
              options={['Piket', 'Mengajar']}
              selected={scheduleKind}
              onSelect={(value) => {
                if (value === 'Piket' || value === 'Mengajar') setScheduleKind(value);
              }}
            />
            {uniqueSchedules.length ? (
              uniqueSchedules.map((item) => (
                <View key={`${item.kind}-${item.id}`} style={styles.scheduleRow}>
                  <View style={styles.scheduleHeader}>
                    <Text style={styles.scheduleKind}>
                      {item.kind === 'picket' ? 'Jadwal Piket' : 'Jadwal Mengajar'}
                    </Text>
                    <Pressable onPress={() => archiveSchedule(item)}>
                      <Text style={styles.archiveLink}>Arsipkan</Text>
                    </Pressable>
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
              onPress={() => setShowNewSchedule((visible) => !visible)}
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
                  title={savingSchedule ? 'Menyimpan...' : 'Simpan jadwal'}
                  disabled={savingSchedule}
                  onPress={() => void addSchedule()}
                />
              </View>
            ) : null}
          </>
        ) : null}
      </Panel>

      {pickerTarget ? (
        <DateTimePicker
          value={pickerValue}
          mode={pickerTarget === 'date' ? 'date' : 'time'}
          is24Hour
          presentation="dialog"
          accentColor={colors.green}
          positiveButton={{ label: 'Pilih' }}
          negativeButton={{ label: 'Batal' }}
          onDismiss={() => setPickerTarget(null)}
          onValueChange={(_event, value) => {
            if (pickerTarget === 'date') setScheduleDate(value);
            if (pickerTarget === 'startTime') setScheduleStartTime(value);
            if (pickerTarget === 'endTime') setScheduleEndTime(value);
            setPickerTarget(null);
          }}
        />
      ) : null}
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
  panelTitle: { marginBottom: 2, color: '#28354A', fontSize: 16, fontWeight: '800' },
  request: { paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line, gap: 6 },
  requestTitle: { color: '#48566B', fontSize: 12, fontWeight: '700' },
  requestDetail: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  photoToggle: { alignSelf: 'flex-start', paddingVertical: 4 },
  photoToggleText: { color: colors.greenDark, fontSize: 11, fontWeight: '700' },
  proofPhoto: { width: '100%', height: 190, borderRadius: 10, backgroundColor: '#EEF2F4' },
  empty: { paddingVertical: 15, color: colors.muted, fontSize: 12, textAlign: 'center' },
  scheduleRow: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line, gap: 5 },
  scheduleHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  scheduleKind: { color: colors.greenDark, fontSize: 10, fontWeight: '700' },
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
