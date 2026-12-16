import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { dashboardApi } from '@/api/endpoints';
import {
  formatIsoDate,
  formatScheduleStatus,
  getInitials,
  type DashboardResponse,
} from '@/api/types';
import {
  AppButton,
  Avatar,
  BrandHeader,
  Page,
  Panel,
  SectionTitle,
  StatusPill,
} from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';
import { PwaInstallBanner } from '@/components/pwa-install-banner';
import { useLabAssist } from '@/context/labassist-context';
import { sortSchedulesByCompletion } from '@/domain/labassist';
import { showAlert } from '@/utils/alert';

export default function DashboardScreen() {
  const router = useRouter();
  const { user, dataVersion, setSelectedSchedule } = useLabAssist();
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }
    if (!silent) {
      setError('');
    }
    try {
      const data = await dashboardApi.get();
      setDashboard(data);
    } catch (err) {
      if (!silent) {
        setError(err instanceof ApiError ? err.message : 'Gagal memuat ringkasan dashboard.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void loadDashboard(false);
    }, [loadDashboard, user]),
  );

  useEffect(() => {
    if (!user || dataVersion === 0) return;
    const timer = setTimeout(() => {
      void loadDashboard(false, true);
    }, 0);
    return () => clearTimeout(timer);
  }, [dataVersion, loadDashboard, user]);

  const firstName = user?.name.trim().split(/\s+/)[0] || 'Asisten';
  const rawStats = dashboard?.stats;
  const stats = {
    picketHours: Number(rawStats?.picketHours ?? 0) || 0,
    teachingSessions: Number(rawStats?.teachingSessions ?? 0) || 0,
    lateCount: Number(rawStats?.lateCount ?? 0) || 0,
    attendancePercent: Number(rawStats?.attendancePercent ?? 0) || 0,
  };
  const todaySchedules = sortSchedulesByCompletion(dashboard?.schedules ?? []);
  const picketRoster =
    dashboard?.picketRoster?.length
      ? dashboard.picketRoster
      : todaySchedules
          .filter((item) => item.kind === 'picket')
          .map((item) => ({
            id: item.id,
            location: item.location,
            startTime: item.startTime,
            endTime: item.endTime,
            people: item.people,
          }));
  const latestAnnouncement = dashboard?.announcements?.[0] ?? null;
  const utilities = dashboard?.utilities ?? [];

  const openUtilityUrl = (url: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    void Linking.openURL(url);
  };

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadDashboard(true)}>
      <BrandHeader
        onNotifications={() => {
          const nextSchedule = todaySchedules.find((item) => item.status === 'scheduled');
          showAlert(
            'Pengingat Hari Ini',
            nextSchedule
              ? `${nextSchedule.title} pukul ${nextSchedule.startTime}–${nextSchedule.endTime} di ${nextSchedule.location}.`
              : 'Tidak ada jadwal aktif yang tersisa untuk hari ini.',
          );
        }}
      />

      <View style={styles.welcome}>
        <Text style={styles.eyebrow}>RINGKASAN HARIAN</Text>
        <Text style={styles.greeting}>Halo, {firstName} </Text>
        <Text style={styles.subtitle}>Berikut ringkasan aktivitas laboratoriummu.</Text>
      </View>

      <PwaInstallBanner />

      {error ? (
        <Panel style={styles.errorPanel}>
          <Text style={styles.errorText}>{error}</Text>
          <AppButton compact variant="outline" title="Coba lagi" onPress={() => void loadDashboard(false)} />
        </Panel>
      ) : null}

      <View style={styles.statGrid}>
        <StatCard label="Total Jam Piket" value={String(stats.picketHours)} unit="jam" tone="green" foot="bulan ini" />
        <StatCard label="Sesi Mengajar" value={String(stats.teachingSessions)} unit="sesi" tone="purple" foot="bulan ini" />
        <StatCard label="Keterlambatan" value={String(stats.lateCount)} unit="kali" tone="amber" foot="bulan ini" />
        <StatCard label="Kehadiran" value={String(stats.attendancePercent)} unit="%" tone="blue" foot="bulan ini" />
      </View>

      <Panel style={styles.rosterPanel}>
        <SectionTitle
          title="Petugas Piket Hari Ini"
          subtitle="Jadwal piket laboratorium"
        />
        {loading && !dashboard ? (
          <ActivityIndicator color={colors.green} style={styles.loader} />
        ) : picketRoster.length ? (
          picketRoster.map((item) => (
            <View key={item.id} style={styles.rosterItem}>
              <View style={styles.rosterHeader}>
                <Text style={styles.rosterTime}>{item.startTime}–{item.endTime}</Text>
                <Text style={styles.rosterLocation}>{item.location}</Text>
              </View>
              <Text style={styles.rosterPeople}>
                {item.people || 'Nama petugas belum tersedia.'}
              </Text>
            </View>
          ))
        ) : (
          <Text style={styles.emptyText}>Tidak ada jadwal piket hari ini.</Text>
        )}
      </Panel>

      <Panel style={styles.schedulePanel}>
        <SectionTitle
          title="Jadwal Hari Ini"
          subtitle={dashboard?.today ? `Tanggal ${dashboard.today}` : 'Aktivitas yang perlu diselesaikan'}
          action={
            <Pressable onPress={() => router.push('/schedule')}>
              <Text style={styles.link}>Semua jadwal</Text>
            </Pressable>
          }
        />
        {loading && !dashboard ? (
          <ActivityIndicator color={colors.green} style={styles.loader} />
        ) : todaySchedules.length ? (
          <View style={styles.scheduleList}>
            {todaySchedules.map((item) => {
              const pill = formatScheduleStatus(item);
              const checkedIn = item.sessionStatus === 'in_progress';
              const completed = item.sessionStatus === 'completed' || item.status === 'completed';
              const canAttend = item.status === 'scheduled' && !completed;
              return (
                <View key={`${item.kind}-${item.assignmentId}`} style={styles.scheduleItem}>
                  <View style={styles.timeColumn}>
                    <Text style={styles.startTime}>{item.startTime}</Text>
                    <Text style={styles.endTime}>{item.endTime}</Text>
                  </View>
                  <View style={styles.scheduleCopy}>
                    <View style={styles.titleLine}>
                      <Text style={styles.scheduleTitle}>
                        {item.title}
                        {item.className ? ` · ${item.className}` : ''}
                      </Text>
                      <StatusPill label={pill.label} tone={pill.tone} />
                    </View>
                    <Text style={styles.scheduleDetail}>{item.location}</Text>
                    {item.people ? <Text style={styles.people}>{item.people}</Text> : null}
                    {completed ? (
                      <Text style={styles.completed}>✓ Absensi selesai</Text>
                    ) : canAttend ? (
                      <AppButton
                        compact
                        title={checkedIn ? 'Absen keluar' : 'Absen masuk'}
                        onPress={() => {
                          setSelectedSchedule(item);
                          router.push({
                            pathname: '/attendance',
                            params: { scheduleId: item.id, kind: item.kind },
                          });
                        }}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={styles.emptyText}>Tidak ada jadwal untuk hari ini.</Text>
        )}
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
        {latestAnnouncement ? (
          <>
            <View style={styles.announcementTag}>
              <Text style={styles.announcementTagText}>
                TERBARU · {formatIsoDate(latestAnnouncement.createdAt).toUpperCase()}
              </Text>
            </View>
            <Text style={styles.announcementTitle}>{latestAnnouncement.title}</Text>
            <Text style={styles.announcementBody} numberOfLines={3}>
              {latestAnnouncement.content}
            </Text>
            <View style={styles.authorRow}>
              <Avatar
                initials={getInitials(latestAnnouncement.author)}
                avatarUrl={latestAnnouncement.authorAvatarUrl}
              />
              <View>
                <Text style={styles.authorName}>{latestAnnouncement.author}</Text>
                <Text style={styles.authorRole}>
                  {latestAnnouncement.role === 'admin' ? 'Koordinator Lab' : 'Asisten Lab'}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                style={styles.readMore}
                onPress={() => router.push('/announcements')}>
                <Text style={styles.readMoreText}>
                  {latestAnnouncement.commentCount
                    ? `${latestAnnouncement.commentCount} komentar · Baca →`
                    : 'Baca →'}
                </Text>
              </Pressable>
            </View>
          </>
        ) : (
          <Text style={styles.emptyText}>Belum ada pengumuman terbaru.</Text>
        )}
      </Panel>

      <Panel style={styles.utilityPanel}>
        <SectionTitle
          title="Utilitas & Tautan Form"
          subtitle="Formulir dan tautan penting laboratorium"
        />
        {utilities.length ? (
          <View style={styles.utilityList}>
            {utilities.map((item) => (
              <View key={item.id} style={styles.utilityItem}>
                <View style={styles.utilityCopy}>
                  <View style={styles.utilityTop}>
                    <View style={styles.utilityBadge}>
                      <Text style={styles.utilityBadgeText}>
                        {item.formKind === 'technical_issue'
                          ? 'Kendala Lab'
                          : item.formKind === 'equipment_loan'
                            ? 'Alat Lab'
                            : item.category || 'Form'}
                      </Text>
                    </View>
                    <Text style={styles.utilityTitle}>{item.title}</Text>
                  </View>
                  {item.description ? (
                    <Text style={styles.utilityDesc}>{item.description}</Text>
                  ) : null}
                  <View style={styles.utilityButtonsRow}>
                    {item.url ? (
                      <Pressable
                        accessibilityRole="link"
                        onPress={() => openUtilityUrl(item.url)}
                        style={({ pressed }) => [styles.utilityActionChip, pressed && styles.utilityPressed]}>
                        <Text style={styles.utilityActionChipText}>Buka Form ↗</Text>
                      </Pressable>
                    ) : null}
                    {item.responseUrl ? (
                      <Pressable
                        accessibilityRole="link"
                        onPress={() => openUtilityUrl(item.responseUrl!)}
                        style={({ pressed }) => [
                          styles.utilityActionChip,
                          styles.utilityResponseChip,
                          pressed && styles.utilityPressed,
                        ]}>
                        <Text style={styles.utilityResponseChipText}>Lihat Response ↗</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.emptyText}>Belum ada tautan utilitas yang tersedia.</Text>
        )}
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
      <View
        style={[
          styles.statMark,
          tone === 'green' && styles.greenMark,
          tone === 'purple' && styles.purpleMark,
          tone === 'amber' && styles.amberMark,
          tone === 'blue' && styles.blueMark,
        ]}
      />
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
  errorPanel: { gap: 10, borderColor: '#F0DCD9', backgroundColor: colors.redSoft },
  errorText: { color: colors.red, fontSize: 12, lineHeight: 17 },
  loader: { paddingVertical: 18 },
  emptyText: { color: colors.muted, fontSize: 12, paddingVertical: 6 },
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
  rosterPanel: { gap: 12 },
  rosterItem: { gap: 5, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  rosterHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  rosterTime: { color: colors.greenDark, fontSize: 11, fontWeight: '700' },
  rosterLocation: { color: colors.muted, fontSize: 11 },
  rosterPeople: { color: colors.ink, fontSize: 12, lineHeight: 18 },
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
  utilityPanel: { gap: 12 },
  utilityList: { gap: 10 },
  utilityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  utilityPressed: { opacity: 0.72 },
  utilityCopy: { flex: 1, gap: 4 },
  utilityTop: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  utilityBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: colors.greenSoft,
  },
  utilityBadgeText: { color: colors.greenDark, fontSize: 9, fontWeight: '800' },
  utilityTitle: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  utilityDesc: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  utilityButtonsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  utilityActionChip: {
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBE6D8',
    backgroundColor: '#F1F8F5',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  utilityActionChipText: { color: colors.greenDark, fontSize: 11, fontWeight: '700' },
  utilityResponseChip: {
    borderColor: '#D6CCF7',
    backgroundColor: colors.purpleSoft,
  },
  utilityResponseChipText: { color: colors.purple, fontSize: 11, fontWeight: '700' },
  quickActions: { flexDirection: 'row', gap: 10 },
});
