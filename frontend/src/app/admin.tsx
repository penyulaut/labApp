import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppButton, ChoiceChips, DemoNotice, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors, schedules } from '@/constants/labassist';
import type { ScheduleKind } from '@/constants/labassist';
import { formatScheduleDate, formatTime, toDateKey } from '@/domain/labassist';

type AdminTab = 'Akun' | 'Tukar jadwal' | 'Izin' | 'Jadwal';
type PickerTarget = 'date' | 'startTime' | 'endTime';
type AdminScheduleSummary = {
  id: string;
  kind: ScheduleKind;
  title: string;
  detail: string;
};

const initialAccounts = [
  { name: 'Rizky Kurniawan', nim: '2310512071', division: 'Jaringan' },
  { name: 'Nabila Putri', nim: '2310512084', division: 'Multimedia' },
];
const initialSwaps = [
  { name: 'Dina Safitri', schedule: 'Piket Lab · 07:30–17:00', date: '26 Feb 2025', substitute: 'Fajar Aji' },
  { name: 'Raka Pratama', schedule: 'Praktikum Basis Data · Kelas A', date: '27 Feb 2025', substitute: 'Aditya Nugraha' },
];
const initialLeaves = [
  { name: 'Fajar Aji', type: 'Izin Akademik', schedule: 'Piket Lab · 07:30–17:00', date: '25 Feb 2025' },
];

export default function AdminScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('Akun');
  const [accounts, setAccounts] = useState(initialAccounts);
  const [swaps, setSwaps] = useState(initialSwaps);
  const [leaves, setLeaves] = useState(initialLeaves);
  const [showNewSchedule, setShowNewSchedule] = useState(false);
  const [scheduleKind, setScheduleKind] = useState<ScheduleKind>('Piket');
  const [scheduleName, setScheduleName] = useState('');
  const [scheduleClass, setScheduleClass] = useState('');
  const [scheduleDate, setScheduleDate] = useState<Date | null>(null);
  const [scheduleStartTime, setScheduleStartTime] = useState<Date | null>(null);
  const [scheduleEndTime, setScheduleEndTime] = useState<Date | null>(null);
  const [scheduleRoom, setScheduleRoom] = useState('');
  const [scheduleLecturer, setScheduleLecturer] = useState('');
  const [scheduleAssistants, setScheduleAssistants] = useState('');
  const [scheduleSemester, setScheduleSemester] = useState('');
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [newSchedules, setNewSchedules] = useState<AdminScheduleSummary[]>([]);
  const visibleSchedules = schedules.filter((item) => item.kind === scheduleKind);
  const visibleNewSchedules = newSchedules.filter((item) => item.kind === scheduleKind);
  const pickerValue =
    pickerTarget === 'date'
      ? scheduleDate ?? new Date()
      : pickerTarget === 'startTime'
        ? scheduleStartTime ?? new Date()
        : scheduleEndTime ?? new Date();

  const updateRequest = (kind: Exclude<AdminTab, 'Jadwal'>, index: number, decision: string) => {
    if (kind === 'Akun') setAccounts((items) => items.filter((_, itemIndex) => itemIndex !== index));
    if (kind === 'Tukar jadwal') setSwaps((items) => items.filter((_, itemIndex) => itemIndex !== index));
    if (kind === 'Izin') setLeaves((items) => items.filter((_, itemIndex) => itemIndex !== index));
    Alert.alert('Demo koordinator', `Pengajuan ${decision === 'Setujui' ? 'disetujui' : 'ditolak'} pada sesi ini.`);
  };

  const addSchedule = () => {
    if (!scheduleDate || !scheduleRoom.trim() || !scheduleAssistants.trim()) {
      Alert.alert(
        'Data belum lengkap',
        scheduleKind === 'Piket'
          ? 'Pilih tanggal dan isi ruang laboratorium serta asisten piket.'
          : 'Lengkapi tanggal, jam mulai dan selesai, praktikum, kelas, ruang, dosen, tim asisten, dan semester.',
      );
      return;
    }

    const dateKey = toDateKey(scheduleDate);
    const dateLabel = formatScheduleDate(dateKey);
    let newSchedule: AdminScheduleSummary;
    if (scheduleKind === 'Piket') {
      newSchedule = {
        id: `piket-${Date.now()}`,
        kind: scheduleKind,
        title: 'Piket Laboratorium',
        detail: `${dateLabel} · 07:30–17:00 · ${scheduleRoom} · Asisten: ${scheduleAssistants}`,
      };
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
        return;
      }

      const startMinutes = scheduleStartTime.getHours() * 60 + scheduleStartTime.getMinutes();
      const endMinutes = scheduleEndTime.getHours() * 60 + scheduleEndTime.getMinutes();
      if (endMinutes <= startMinutes) {
        Alert.alert('Waktu tidak valid', 'Jam selesai harus setelah jam mulai.');
        return;
      }

      newSchedule = {
        id: `mengajar-${Date.now()}`,
        kind: scheduleKind,
        title: `${scheduleName} · ${scheduleClass}`,
        detail: `${dateLabel} · ${formatTime(scheduleStartTime)}–${formatTime(scheduleEndTime)} · ${scheduleRoom} · Dosen: ${scheduleLecturer} · Tim asisten: ${scheduleAssistants} · ${scheduleSemester}`,
      };
    }
    setNewSchedules((items) => [...items, newSchedule]);
    setScheduleName('');
    setScheduleClass('');
    setScheduleDate(null);
    setScheduleStartTime(null);
    setScheduleEndTime(null);
    setScheduleRoom('');
    setScheduleLecturer('');
    setScheduleAssistants('');
    setScheduleSemester('');
    setShowNewSchedule(false);
    Alert.alert('Demo koordinator', 'Jadwal baru ditambahkan pada sesi aplikasi ini.');
  };

  return (
    <Page>
      <ScreenHeading
        eyebrow="AKSES KOORDINATOR"
        title="Administrasi Lab"
        subtitle="Tinjau permintaan asisten dan kelola jadwal laboratorium."
        onBack={() => router.back()}
      />
      <DemoNotice>Panel contoh. Persetujuan dan perubahan jadwal hanya tersimpan sementara.</DemoNotice>
      <View style={styles.stats}>
        <Metric label="Akun menunggu" value={String(accounts.length)} />
        <Metric label="Tukar jadwal" value={String(swaps.length)} />
        <Metric label="Asisten aktif" value="24" />
        <Metric label="Kehadiran" value="94%" />
      </View>
      <View style={styles.tabs}>
        {(['Akun', 'Tukar jadwal', 'Izin', 'Jadwal'] as AdminTab[]).map((item) => (
          <Pressable key={item} onPress={() => setTab(item)} style={[styles.tab, tab === item && styles.tabSelected]}>
            <Text style={[styles.tabText, tab === item && styles.tabTextSelected]}>{item}</Text>
          </Pressable>
        ))}
      </View>
      <Panel style={styles.panel}>
        <Text style={styles.panelTitle}>{tab === 'Akun' ? 'Akun asisten baru' : tab === 'Tukar jadwal' ? 'Permintaan tukar jadwal' : tab === 'Izin' ? 'Permintaan izin / sakit' : 'Jadwal laboratorium'}</Text>
        {tab === 'Akun' ? (
          accounts.length ? accounts.map((item, index) => (
            <RequestCard
              key={item.nim}
              title={item.name}
              detail={`NIM ${item.nim} · Divisi ${item.division}`}
              onDecision={(decision) => updateRequest('Akun', index, decision)}
            />
          )) : <Empty text="Tidak ada akun yang menunggu verifikasi." />
        ) : null}
        {tab === 'Tukar jadwal' ? (
          swaps.length ? swaps.map((item, index) => (
            <RequestCard
              key={`${item.name}-${item.date}`}
              title={item.name}
              detail={`${item.schedule} · ${item.date} · Pengganti: ${item.substitute}`}
              onDecision={(decision) => updateRequest('Tukar jadwal', index, decision)}
            />
          )) : <Empty text="Tidak ada permintaan tukar jadwal yang menunggu." />
        ) : null}
        {tab === 'Izin' ? (
          leaves.length ? leaves.map((item, index) => (
            <RequestCard
              key={`${item.name}-${item.date}`}
              title={`${item.name} · ${item.type}`}
              detail={`${item.schedule} · ${item.date} · Bukti foto terlampir`}
              onDecision={(decision) => updateRequest('Izin', index, decision)}
            />
          )) : <Empty text="Tidak ada pengajuan izin yang menunggu." />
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
            {visibleSchedules.map((item) => (
              <View key={item.id} style={styles.scheduleRow}>
                <Text style={styles.scheduleKind}>
                  {item.kind === 'Piket' ? 'Jadwal Piket' : 'Jadwal Mengajar'}
                </Text>
                <Text style={styles.requestTitle}>
                  {item.title}{item.className ? ` · ${item.className}` : ''}
                </Text>
                <Text style={styles.requestDetail}>
                  {formatScheduleDate(item.date)} · {item.startTime}–{item.endTime} · {item.location}
                  {item.lecturer ? ` · Dosen: ${item.lecturer}` : ''}
                  {` · Asisten: ${item.people}`}
                </Text>
              </View>
            ))}
            {visibleNewSchedules.map((item) => (
              <View key={item.id} style={styles.scheduleRow}>
                <Text style={styles.scheduleKind}>
                  {item.kind === 'Piket' ? 'Jadwal Piket' : 'Jadwal Mengajar'}
                </Text>
                <Text style={styles.requestTitle}>{item.title}</Text>
                <Text style={styles.requestDetail}>{item.detail}</Text>
              </View>
            ))}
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
                    <Text style={styles.fixedHoursNote}>Piket berlangsung penuh setiap hari, pukul 07:30–17:00.</Text>
                    <View style={styles.timeFieldsRow}>
                      <StaticTimeField label="Jam mulai" value="07:30" />
                      <StaticTimeField label="Jam selesai" value="17:00" />
                    </View>
                    <TextField label="Ruang laboratorium" value={scheduleRoom} onChangeText={setScheduleRoom} placeholder="Lab Jaringan Komputer" />
                    <TextField label="Asisten yang bertugas" value={scheduleAssistants} onChangeText={setScheduleAssistants} placeholder="Pisahkan nama dengan koma" />
                  </>
                ) : (
                  <>
                    <TextField label="Nama mata kuliah / praktikum" value={scheduleName} onChangeText={setScheduleName} placeholder="Praktikum Basis Data" />
                    <TextField label="Kelas" value={scheduleClass} onChangeText={setScheduleClass} placeholder="Kelas A" />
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
                    <TextField label="Ruang laboratorium" value={scheduleRoom} onChangeText={setScheduleRoom} placeholder="Lab Pemrograman 2" />
                    <TextField label="Dosen pengampu" value={scheduleLecturer} onChangeText={setScheduleLecturer} placeholder="Nama dosen" />
                    <TextField label="Tim asisten" value={scheduleAssistants} onChangeText={setScheduleAssistants} placeholder="Pisahkan nama dengan koma" />
                    <TextField label="Semester" value={scheduleSemester} onChangeText={setScheduleSemester} placeholder="Contoh: Ganjil 2026/2027" />
                  </>
                )}
                <AppButton title="Simpan jadwal" onPress={addSchedule} />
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
  onDecision,
}: {
  title: string;
  detail: string;
  onDecision: (decision: string) => void;
}) {
  return (
    <View style={styles.request}>
      <Text style={styles.requestTitle}>{title}</Text>
      <Text style={styles.requestDetail}>{detail}</Text>
      <View style={styles.actions}>
        <AppButton compact variant="danger" title="Tolak" onPress={() => onDecision('Tolak')} />
        <AppButton compact title="Setujui" onPress={() => onDecision('Setujui')} />
      </View>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return <Text style={styles.empty}>{text}</Text>;
}

const styles = StyleSheet.create({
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
  empty: { paddingVertical: 15, color: colors.muted, fontSize: 12, textAlign: 'center' },
  scheduleRow: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line, gap: 5 },
  scheduleKind: { color: colors.greenDark, fontSize: 10, fontWeight: '700' },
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
});
