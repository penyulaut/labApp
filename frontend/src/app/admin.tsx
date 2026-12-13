import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppButton, DemoNotice, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors, schedules } from '@/constants/labassist';

type AdminTab = 'Akun' | 'Tukar jadwal' | 'Izin' | 'Jadwal';

const initialAccounts = [
  { name: 'Rizky Kurniawan', nim: '2310512071', division: 'Jaringan' },
  { name: 'Nabila Putri', nim: '2310512084', division: 'Multimedia' },
];
const initialSwaps = [
  { name: 'Dina Safitri', schedule: 'Piket Lab · Shift Pagi', date: '26 Feb 2025', substitute: 'Fajar Aji' },
  { name: 'Raka Pratama', schedule: 'Praktikum Basis Data · Kelas A', date: '27 Feb 2025', substitute: 'Aditya Nugraha' },
];
const initialLeaves = [
  { name: 'Fajar Aji', type: 'Izin Akademik', schedule: 'Piket Lab · Shift Siang', date: '25 Feb 2025' },
];

export default function AdminScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('Akun');
  const [accounts, setAccounts] = useState(initialAccounts);
  const [swaps, setSwaps] = useState(initialSwaps);
  const [leaves, setLeaves] = useState(initialLeaves);
  const [showNewSchedule, setShowNewSchedule] = useState(false);
  const [scheduleName, setScheduleName] = useState('');
  const [scheduleDay, setScheduleDay] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [scheduleRoom, setScheduleRoom] = useState('');
  const [newSchedules, setNewSchedules] = useState<string[]>([]);

  const updateRequest = (kind: Exclude<AdminTab, 'Jadwal'>, index: number, decision: string) => {
    if (kind === 'Akun') setAccounts((items) => items.filter((_, itemIndex) => itemIndex !== index));
    if (kind === 'Tukar jadwal') setSwaps((items) => items.filter((_, itemIndex) => itemIndex !== index));
    if (kind === 'Izin') setLeaves((items) => items.filter((_, itemIndex) => itemIndex !== index));
    Alert.alert('Demo koordinator', `Pengajuan ${decision === 'Setujui' ? 'disetujui' : 'ditolak'} pada sesi ini.`);
  };

  const addSchedule = () => {
    if (!scheduleName.trim() || !scheduleDay.trim() || !scheduleTime.trim() || !scheduleRoom.trim()) {
      Alert.alert('Data belum lengkap', 'Isi nama, hari, waktu, dan ruang laboratorium.');
      return;
    }
    setNewSchedules((items) => [...items, `${scheduleName} · ${scheduleDay} · ${scheduleTime} · ${scheduleRoom}`]);
    setScheduleName('');
    setScheduleDay('');
    setScheduleTime('');
    setScheduleRoom('');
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
            {schedules.slice(0, 3).map((item) => (
              <View key={item.id} style={styles.scheduleRow}>
                <Text style={styles.requestTitle}>{item.title} · {item.shift}</Text>
                <Text style={styles.requestDetail}>{item.day} · {item.time} · {item.location}</Text>
              </View>
            ))}
            {newSchedules.map((item) => <Text key={item} style={styles.requestDetail}>{item}</Text>)}
            <AppButton
              title={showNewSchedule ? 'Tutup form' : 'Tambah jadwal'}
              variant="outline"
              onPress={() => setShowNewSchedule((visible) => !visible)}
            />
            {showNewSchedule ? (
              <View style={styles.newScheduleForm}>
                <TextField label="Nama jadwal" value={scheduleName} onChangeText={setScheduleName} placeholder="Contoh: Piket Shift Siang" />
                <TextField label="Hari" value={scheduleDay} onChangeText={setScheduleDay} placeholder="Senin" />
                <TextField label="Waktu" value={scheduleTime} onChangeText={setScheduleTime} placeholder="08:00–12:00" />
                <TextField label="Ruang laboratorium" value={scheduleRoom} onChangeText={setScheduleRoom} placeholder="Lab Jaringan Komputer" />
                <AppButton title="Simpan jadwal" onPress={addSchedule} />
              </View>
            ) : null}
          </>
        ) : null}
      </Panel>
    </Page>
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
  newScheduleForm: { gap: 12, paddingTop: 12 },
});
