import { useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppButton, Avatar, BrandHeader, DemoNotice, Page, Panel, SectionTitle, StatusPill } from '@/components/labassist-ui';
import { colors, schedules } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';

const todaySchedules = schedules.filter(
  (item) => item.day === 'Senin' && item.people.includes('Aditya Nugraha'),
);

export default function DashboardScreen() {
  const router = useRouter();
  const { attendance } = useLabAssist();

  return (
    <Page>
      <BrandHeader
        onNotifications={() =>
          Alert.alert('Notifikasi', 'Pengingat: Praktikum Basis Data dimulai pukul 13:00.')
        }
      />

      <View style={styles.welcome}>
        <Text style={styles.eyebrow}>RINGKASAN HARIAN · DATA CONTOH</Text>
        <Text style={styles.greeting}>Selamat pagi, Aditya ✦</Text>
        <Text style={styles.subtitle}>Berikut ringkasan aktivitas laboratoriummu.</Text>
      </View>

      <DemoNotice>
        Data contoh untuk pratinjau frontend. Jadwal dan absensi belum tersambung ke server.
      </DemoNotice>

      <View style={styles.statGrid}>
        <StatCard label="Total Jam Piket" value="24" unit="jam" tone="green" foot="bulan ini" />
        <StatCard label="Sesi Mengajar" value="8" unit="sesi" tone="purple" foot="bulan ini" />
        <StatCard label="Keterlambatan" value="1" unit="kali" tone="amber" foot="bulan ini" />
        <StatCard label="Kehadiran" value="96" unit="%" tone="blue" foot="sangat baik" />
      </View>

      <Panel style={styles.schedulePanel}>
        <SectionTitle
          title="Jadwal Hari Ini"
          subtitle="Aktivitas yang perlu diselesaikan"
          action={
            <Pressable onPress={() => router.push('/schedule')}>
              <Text style={styles.link}>Semua jadwal</Text>
            </Pressable>
          }
        />
        <View style={styles.scheduleList}>
          {todaySchedules.map((item) => {
            const state = attendance[item.id];
            const checkedIn = state === 'Sudah masuk';
            const completed = state === 'Selesai';
            return (
              <View key={item.id} style={styles.scheduleItem}>
                <View style={styles.timeColumn}>
                  <Text style={styles.startTime}>{item.time.split(' – ')[0]}</Text>
                  <Text style={styles.endTime}>{item.time.split(' – ')[1]}</Text>
                </View>
                <View style={styles.scheduleCopy}>
                  <View style={styles.titleLine}>
                    <Text style={styles.scheduleTitle}>{item.title}</Text>
                    <StatusPill
                      label={state || item.status}
                      tone={checkedIn ? 'green' : completed ? 'gray' : 'amber'}
                    />
                  </View>
                  <Text style={styles.scheduleDetail}>
                    {item.location} · {item.shift}
                  </Text>
                  <Text style={styles.people}>{item.people}</Text>
                  {completed ? (
                    <Text style={styles.completed}>✓ Absensi selesai</Text>
                  ) : (
                    <AppButton
                      compact
                      title={checkedIn ? 'Absen keluar' : 'Absen masuk'}
                      onPress={() =>
                        router.push({
                          pathname: '/attendance',
                          params: { scheduleId: item.id },
                        })
                      }
                    />
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </Panel>

      <Panel style={styles.announcementPanel}>
        <SectionTitle
          title="Pengumuman"
          subtitle="Informasi terbaru dari Koordinator Lab"
          action={
            <Pressable onPress={() => router.push('/announcements')}>
              <Text style={styles.link}>Lihat semua</Text>
            </Pressable>
          }
        />
        <View style={styles.announcementTag}>
          <Text style={styles.announcementTagText}>PENTING · 23 FEB 2025</Text>
        </View>
        <Text style={styles.announcementTitle}>Rapat Evaluasi Asisten Laboratorium</Text>
        <Text style={styles.announcementBody}>
          Seluruh asisten diharapkan hadir pada rapat evaluasi tengah semester.
        </Text>
        <View style={styles.authorRow}>
          <Avatar initials="MK" />
          <View>
            <Text style={styles.authorName}>Dr. Maya Kusuma</Text>
            <Text style={styles.authorRole}>Koordinator Lab</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            style={styles.readMore}
            onPress={() => router.push('/announcements')}>
            <Text style={styles.readMoreText}>Baca →</Text>
          </Pressable>
        </View>
      </Panel>

      <View style={styles.quickActions}>
        <AppButton title="Ajukan izin" variant="outline" onPress={() => router.push('/leave')} />
        <AppButton title="Tukar jadwal" variant="outline" onPress={() => router.push('/swap')} />
      </View>
    </Page>
  );
}

function StatCard({
  label,
  value,
  unit,
  tone,
  foot,
}: {
  label: string;
  value: string;
  unit: string;
  tone: 'green' | 'purple' | 'amber' | 'blue';
  foot: string;
}) {
  return (
    <Panel style={styles.statCard}>
      <View style={[styles.statMark, tone === 'green' && styles.greenMark, tone === 'purple' && styles.purpleMark, tone === 'amber' && styles.amberMark, tone === 'blue' && styles.blueMark]} />
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>
        {value} <Text style={styles.statUnit}>{unit}</Text>
      </Text>
      <Text style={styles.statFoot}>{foot}</Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  welcome: { gap: 5, paddingTop: 4 },
  eyebrow: { color: colors.softMuted, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  greeting: { color: colors.ink, fontSize: 23, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { width: '48%', minHeight: 128, padding: 13, gap: 6 },
  statMark: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.green },
  greenMark: { backgroundColor: colors.green },
  purpleMark: { backgroundColor: colors.purple },
  amberMark: { backgroundColor: colors.amber },
  blueMark: { backgroundColor: colors.blue },
  statLabel: { color: colors.muted, fontSize: 11 },
  statValue: { color: '#263348', fontSize: 23, fontWeight: '800' },
  statUnit: { color: colors.muted, fontSize: 11, fontWeight: '500' },
  statFoot: { color: colors.softMuted, fontSize: 10 },
  schedulePanel: { gap: 14 },
  link: { color: colors.greenDark, fontSize: 11, fontWeight: '700' },
  scheduleList: { gap: 12 },
  scheduleItem: { flexDirection: 'row', gap: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F0F2F5' },
  timeColumn: { width: 45, gap: 4, paddingTop: 2 },
  startTime: { color: '#39475C', fontSize: 12, fontWeight: '700' },
  endTime: { color: colors.softMuted, fontSize: 11 },
  scheduleCopy: { flex: 1, gap: 7 },
  titleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  scheduleTitle: { color: '#344156', fontSize: 13, fontWeight: '700' },
  scheduleDetail: { color: '#8490A0', fontSize: 11, lineHeight: 16 },
  people: { color: colors.softMuted, fontSize: 10 },
  completed: { color: colors.greenDark, fontSize: 11, fontWeight: '700' },
  announcementPanel: { gap: 11 },
  announcementTag: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, backgroundColor: colors.amberSoft },
  announcementTagText: { color: '#BD7943', fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  announcementTitle: { color: '#39465A', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  announcementBody: { color: '#8490A0', fontSize: 12, lineHeight: 18 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingTop: 11, borderTopWidth: 1, borderTopColor: colors.line },
  authorName: { color: '#617085', fontSize: 11, fontWeight: '700' },
  authorRole: { marginTop: 2, color: colors.softMuted, fontSize: 10 },
  readMore: { marginLeft: 'auto', padding: 8 },
  readMoreText: { color: colors.greenDark, fontSize: 11, fontWeight: '700' },
  quickActions: { flexDirection: 'row', gap: 10 },
});
