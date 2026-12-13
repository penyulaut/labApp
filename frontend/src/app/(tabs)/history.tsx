import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { ChoiceChips, DemoNotice, Page, Panel, ScreenHeading, StatusPill } from '@/components/labassist-ui';
import { colors, sampleActivities } from '@/constants/labassist';
import type { Activity } from '@/constants/labassist';
import { filterActivities } from '@/domain/labassist';

export default function HistoryScreen() {
  const [kind, setKind] = useState('Semua');
  const [month, setMonth] = useState('Februari');
  const [year, setYear] = useState('2025');
  const filtered = filterActivities(sampleActivities, {
    kind: kind as 'Semua' | Activity['type'],
    month,
    year,
  });

  return (
    <Page>
      <ScreenHeading
        eyebrow="REKAP KEHADIRAN"
        title="Riwayat Absensi"
        subtitle="Pantau kehadiran dan aktivitas laboratoriummu."
      />
      <DemoNotice>Riwayat dan statistik menggunakan data contoh, bukan catatan server.</DemoNotice>
      {/* <View style={styles.stats}>
        <Summary label="Jam piket" value="24 jam" />
        <Summary label="Sesi mengajar" value="8 sesi" />
        <Summary label="Terlambat" value="1 kali" />
        <Summary label="Kehadiran" value="96%" />
      </View> */}
      <Panel style={styles.filterPanel}>
        <ChoiceChips label="Bulan" options={['Februari', 'Januari', 'Semua']} selected={month} onSelect={setMonth} />
        <ChoiceChips label="Tahun" options={['2025', '2024', 'Semua']} selected={year} onSelect={setYear} />
        <ChoiceChips label="Aktivitas" options={['Semua', 'Piket', 'Mengajar']} selected={kind} onSelect={setKind} />
      </Panel>
      <View style={styles.listHeading}>
        <Text style={styles.listTitle}>Log Kehadiran</Text>
        <Text style={styles.count}>{filtered.length} aktivitas</Text>
      </View>
      {filtered.length ? (
        filtered.map((activity, index) => (
          <ActivityCard
            activity={activity}
            key={`${activity.date}-${index}`}
            onPress={() => showActivity(activity)}
          />
        ))
      ) : (
        <Panel style={styles.empty}>
          <Text style={styles.emptyTitle}>Tidak ada aktivitas pada filter ini.</Text>
          <Text style={styles.emptyText}>Data riwayat lain akan muncul setelah backend tersedia.</Text>
        </Panel>
      )}
    </Page>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <Panel style={styles.summaryCard}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </Panel>
  );
}

function ActivityCard({ activity, onPress }: { activity: Activity; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Panel style={styles.activityCard}>
        <View style={[styles.typeIcon, activity.type === 'Mengajar' && styles.teachingIcon]}>
          <Text style={[styles.typeText, activity.type === 'Mengajar' && styles.teachingText]}>
            {activity.type === 'Piket' ? 'P' : 'M'}
          </Text>
        </View>
        <View style={styles.activityCopy}>
          <Text style={styles.activityTitle}>{activity.title}</Text>
          <Text style={styles.activityDetail}>{activity.detail}</Text>
          <Text style={styles.activityDate}>{activity.date}</Text>
          <Text style={styles.times}>Masuk {activity.checkIn} · Keluar {activity.checkOut}</Text>
          <StatusPill label={activity.status} tone={activity.status === 'Terlambat' ? 'amber' : 'green'} />
        </View>
        <Text style={styles.arrow}>›</Text>
      </Panel>
    </Pressable>
  );
}

function showActivity(activity: Activity) {
  Alert.alert(
    'Detail kehadiran',
    `${activity.title}\n${activity.detail}\n\nCheck-in: ${activity.checkIn}\nCheck-out: ${activity.checkOut}\nStatus: ${activity.status}\n\nBukti foto tersedia setelah integrasi penyimpanan backend.`,
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  summaryCard: { width: '48%', padding: 13, gap: 6 },
  summaryLabel: { color: colors.muted, fontSize: 11 },
  summaryValue: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  filterPanel: { gap: 15 },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listTitle: { color: '#28354A', fontSize: 17, fontWeight: '700' },
  count: { color: colors.softMuted, fontSize: 11 },
  activityCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 13 },
  typeIcon: { width: 31, height: 31, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: colors.greenSoft },
  teachingIcon: { backgroundColor: colors.purpleSoft },
  typeText: { color: colors.greenDark, fontSize: 12, fontWeight: '800' },
  teachingText: { color: colors.purple },
  activityCopy: { flex: 1, gap: 5 },
  activityTitle: { color: '#475468', fontSize: 13, fontWeight: '700' },
  activityDetail: { color: colors.muted, fontSize: 11 },
  activityDate: { marginTop: 2, color: colors.softMuted, fontSize: 10 },
  times: { color: '#748093', fontSize: 10 },
  arrow: { color: '#A6AFBB', fontSize: 23 },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 26 },
  emptyTitle: { color: '#4A586D', fontSize: 13, fontWeight: '700' },
  emptyText: { color: colors.muted, fontSize: 11, textAlign: 'center' },
});
