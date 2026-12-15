import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { scheduleApi } from '@/api/endpoints';
import { formatScheduleStatus, type ApiSchedule } from '@/api/types';
import {
  AppButton,
  ChoiceChips,
  Page,
  Panel,
  ScreenHeading,
  StatusPill,
} from '@/components/labassist-ui';
import { colors, type ScheduleKind } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import {
  formatScheduleDate,
  getScheduleDateBadge,
  getScheduleWeekday,
  sortSchedulesByCompletion,
} from '@/domain/labassist';

const days = ['Semua', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export default function ScheduleScreen() {
  const router = useRouter();
  const { user, dataVersion, setSelectedSchedule } = useLabAssist();
  const [kind, setKind] = useState<ScheduleKind>('Piket');
  const [day, setDay] = useState('Semua');
  const [items, setItems] = useState<ApiSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadSchedules = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }
    if (!silent) {
      setError('');
    }
    try {
      const data = await scheduleApi.list();
      setItems(data);
    } catch (err) {
      if (!silent) {
        setError(err instanceof ApiError ? err.message : 'Gagal memuat jadwal.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void loadSchedules(false);
    }, [loadSchedules, user]),
  );

  useEffect(() => {
    if (!user || dataVersion === 0) return;
    const timer = setTimeout(() => {
      void loadSchedules(false, true);
    }, 0);
    return () => clearTimeout(timer);
  }, [dataVersion, loadSchedules, user]);

  const filtered = useMemo(() => {
    const targetKind = kind === 'Piket' ? 'picket' : 'teaching';
    return sortSchedulesByCompletion(
      items.filter(
        (item) =>
          item.kind === targetKind && (day === 'Semua' || getScheduleWeekday(item.date) === day),
      ),
    );
  }, [day, items, kind]);

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadSchedules(true)}>
      <ScreenHeading
        eyebrow="PERENCANAAN AKTIVITAS"
        title="Jadwal Saya"
        subtitle="Jadwal piket dan pendampingan praktikum dalam satu tempat."
      />
      <Panel style={styles.panel}>
        <ChoiceChips
          label="Jenis jadwal"
          options={['Piket', 'Mengajar']}
          selected={kind}
          onSelect={(value) => setKind(value as ScheduleKind)}
        />
        <ChoiceChips label="Hari" options={days} selected={day} onSelect={setDay} />
      </Panel>

      {error ? (
        <Panel style={styles.errorPanel}>
          <Text style={styles.errorText}>{error}</Text>
          <AppButton compact variant="outline" title="Coba lagi" onPress={() => void loadSchedules(false)} />
        </Panel>
      ) : null}

      {loading && !items.length ? (
        <ActivityIndicator color={colors.green} style={styles.loader} />
      ) : filtered.length ? (
        filtered.map((item) => {
          const pill = formatScheduleStatus(item);
          const checkedIn = item.sessionStatus === 'in_progress';
          const completed = item.sessionStatus === 'completed' || item.status === 'completed';
          const canAct = item.status === 'scheduled' && !completed;
          const dateBadge = getScheduleDateBadge(item.date);
          return (
            <Panel key={`${item.kind}-${item.assignmentId}`} style={styles.scheduleCard}>
              <View style={styles.dateBadge}>
                <Text style={styles.dateNumber}>{dateBadge.day}</Text>
                <Text style={styles.dateMonth}>{dateBadge.month}</Text>
              </View>
              <View style={styles.cardContent}>
                <View style={styles.titleRow}>
                  <Text style={styles.title}>{item.title}</Text>
                  <StatusPill label={pill.label} tone={pill.tone} />
                </View>
                <Text style={styles.detail}>{formatScheduleDate(item.date)}</Text>
                <Text style={styles.detail}>
                  {item.startTime}–{item.endTime} · {item.location}
                </Text>
                <Text style={styles.detail}>
                  {item.className ? `${item.className} · ` : ''}Asisten: {item.people || '-'}
                </Text>
                {item.lecturer ? <Text style={styles.detail}>Dosen: {item.lecturer}</Text> : null}
                {item.semester ? <Text style={styles.detail}>Semester: {item.semester}</Text> : null}
                <View style={styles.actions}>
                  <AppButton
                    compact
                    variant="outline"
                    title="Ajukan tukar"
                    disabled={!canAct || checkedIn}
                    onPress={() => {
                      setSelectedSchedule(item);
                      router.push({
                        pathname: '/swap',
                        params: { assignmentId: item.assignmentId, kind: item.kind },
                      });
                    }}
                  />
                  <AppButton
                    compact
                    title={completed ? 'Selesai' : checkedIn ? 'Absen keluar' : 'Absensi'}
                    disabled={!canAct}
                    onPress={() => {
                      setSelectedSchedule(item);
                      router.push({
                        pathname: '/attendance',
                        params: { scheduleId: item.id, kind: item.kind },
                      });
                    }}
                  />
                </View>
              </View>
            </Panel>
          );
        })
      ) : (
        <Panel style={styles.empty}>
          <Text style={styles.emptyTitle}>
            Belum ada jadwal {kind.toLowerCase()} {day === 'Semua' ? '' : `hari ${day}`}
          </Text>
          <Text style={styles.emptyText}>Tarik ke bawah untuk memuat ulang jadwal dari server.</Text>
        </Panel>
      )}
      <Pressable onPress={() => router.push('/leave')} style={styles.leaveLink}>
        <Text style={styles.leaveLinkText}>Tidak bisa hadir? Ajukan izin / sakit →</Text>
      </Pressable>
    </Page>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 16 },
  errorPanel: { gap: 10, borderColor: '#F0DCD9', backgroundColor: colors.redSoft },
  errorText: { color: colors.red, fontSize: 12 },
  loader: { paddingVertical: 28 },
  scheduleCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 13 },
  dateBadge: { width: 45, height: 52, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 11, backgroundColor: '#F1F8F5' },
  dateNumber: { color: colors.greenDark, fontSize: 17, fontWeight: '800' },
  dateMonth: { color: '#7C988C', fontSize: 9, fontWeight: '700' },
  cardContent: { flex: 1, gap: 8 },
  titleRow: { alignItems: 'flex-start', gap: 7 },
  title: { color: '#344156', fontSize: 14, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 },
  empty: { alignItems: 'center', gap: 7, paddingVertical: 28 },
  emptyTitle: { color: '#4A586D', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 11, textAlign: 'center' },
  leaveLink: { alignSelf: 'center', padding: 8 },
  leaveLinkText: { color: colors.greenDark, fontSize: 12, fontWeight: '700' },
});
