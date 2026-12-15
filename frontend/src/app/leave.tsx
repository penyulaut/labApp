import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { leaveApi, scheduleApi } from '@/api/endpoints';
import {
  formatIsoDate,
  formatLeaveStatus,
  formatLeaveTypeLabel,
  mapLeaveTypeToApi,
  type ApiSchedule,
  type LeaveRequestItem,
} from '@/api/types';
import {
  AppButton,
  ChoiceChips,
  Page,
  Panel,
  ScreenHeading,
  StatusPill,
  TextField,
} from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import { formatScheduleDate } from '@/domain/labassist';
import { showAlert } from '@/utils/alert';

export default function LeaveScreen() {
  const router = useRouter();
  const { user, evidencePhoto, setEvidencePhoto, dataVersion, bumpDataVersion } = useLabAssist();
  const [schedules, setSchedules] = useState<ApiSchedule[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedKey, setSelectedKey] = useState('');
  const [leaveType, setLeaveType] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }
    try {
      const [scheduleList, leaveList] = await Promise.all([
        scheduleApi.list(),
        leaveApi.list(),
      ]);
      setSchedules(scheduleList);
      setLeaves(leaveList);
    } catch (err) {
      if (!silent) {
        setError(err instanceof ApiError ? err.message : 'Gagal memuat data izin.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void loadData(false);
    }, [loadData, user]),
  );

  useEffect(() => {
    if (!user || dataVersion === 0) return;
    const timer = setTimeout(() => {
      void loadData(false, true);
    }, 0);
    return () => clearTimeout(timer);
  }, [dataVersion, loadData, user]);

  const eligibleSchedules = useMemo(
    () =>
      schedules.filter(
        (item) => item.status === 'scheduled' && !item.sessionStatus,
      ),
    [schedules],
  );

  const submit = async () => {
    const selectedSchedule = eligibleSchedules.find(
      (item) => `${item.kind}-${item.assignmentId}` === selectedKey,
    );
    if (!selectedSchedule || !leaveType) {
      setError('Pilih jadwal dan jenis pengajuan.');
      return;
    }
    if (reason.trim().length < 10) {
      setError('Keterangan minimal 10 karakter.');
      return;
    }
    if (!evidencePhoto) {
      setError('Ambil foto bukti dengan kamera sebelum mengirim.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await leaveApi.create({
        scheduleType: selectedSchedule.kind,
        assignmentId: selectedSchedule.assignmentId,
        leaveType: mapLeaveTypeToApi(leaveType),
        reason,
        photoUri: evidencePhoto,
      });
      setEvidencePhoto(null);
      setSelectedKey('');
      setLeaveType('');
      setReason('');
      bumpDataVersion();
      await loadData(true);
      showAlert(
        'Pengajuan terkirim',
        `${leaveType} · ${selectedSchedule.title} berhasil dikirim dan menunggu persetujuan koordinator.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pengajuan izin.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadData(true)}>
      <ScreenHeading
        eyebrow="PERMOHONAN KETIDAKHADIRAN"
        title="Izin / Sakit"
        subtitle="Sampaikan ketidakhadiran dan lampirkan bukti foto dari kamera."
        onBack={() => router.back()}
      />

      <Panel style={styles.form}>
        <Text style={styles.sectionTitle}>Form pengajuan izin</Text>
        <Text style={styles.fieldLabel}>Jadwal yang tidak dapat dihadiri</Text>
        {loading && !schedules.length ? (
          <ActivityIndicator color={colors.green} style={styles.loader} />
        ) : eligibleSchedules.length ? (
          eligibleSchedules.map((item) => {
            const key = `${item.kind}-${item.assignmentId}`;
            return (
              <View key={key} style={styles.scheduleChoice}>
                <Text style={styles.scheduleText}>
                  {item.title}
                  {item.className ? ` · ${item.className}` : ''} · {formatScheduleDate(item.date)} ·{' '}
                  {item.startTime}–{item.endTime}
                </Text>
                <AppButton
                  compact
                  variant={selectedKey === key ? 'primary' : 'outline'}
                  title={selectedKey === key ? 'Dipilih' : 'Pilih'}
                  onPress={() => {
                    setSelectedKey(key);
                    setError('');
                  }}
                />
              </View>
            );
          })
        ) : (
          <Text style={styles.emptyText}>Tidak ada jadwal mendatang yang dapat diajukan izin.</Text>
        )}

        <ChoiceChips
          label="Jenis pengajuan"
          options={['Sakit', 'Izin Akademik', 'Lainnya']}
          selected={leaveType}
          onSelect={(value) => {
            setLeaveType(value);
            setError('');
          }}
        />
        <TextField
          label="Keterangan"
          multiline
          value={reason}
          onChangeText={(value) => {
            setReason(value);
            setError('');
          }}
          placeholder="Jelaskan alasan pengajuan (minimal 10 karakter)"
        />
        <View style={styles.evidenceRow}>
          <View style={styles.evidenceCopy}>
            <Text style={styles.evidenceTitle}>Bukti pendukung</Text>
            <Text style={styles.evidenceHint}>
              Ambil foto surat atau dokumen dengan kamera (maks. 500 KB).
            </Text>
          </View>
          <AppButton
            compact
            variant="outline"
            title={evidencePhoto ? 'Ambil ulang' : 'Buka kamera'}
            onPress={() => router.push({ pathname: '/attendance', params: { mode: 'evidence' } })}
          />
        </View>
        {evidencePhoto ? (
          <Image source={{ uri: evidencePhoto }} style={styles.preview} resizeMode="cover" />
        ) : (
          <Text style={styles.noPhoto}>Foto bukti belum diambil</Text>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton
          title={submitting ? 'Mengirim...' : 'Kirim pengajuan'}
          disabled={submitting}
          onPress={() => void submit()}
        />
      </Panel>

      <Panel style={styles.historyPanel}>
        <Text style={styles.sectionTitle}>Riwayat Pengajuan Izin</Text>
        {leaves.length ? (
          leaves.map((item) => {
            const pill = formatLeaveStatus(item.status);
            return (
              <View key={item.id} style={styles.historyRow}>
                <View style={styles.historyHeader}>
                  <Text style={styles.historyType}>
                    {formatLeaveTypeLabel(item.leaveType)} ·{' '}
                    {item.scheduleType === 'picket' ? 'Piket' : 'Mengajar'}
                  </Text>
                  <StatusPill label={pill.label} tone={pill.tone} />
                </View>
                <Text style={styles.historyReason}>{item.reason}</Text>
                <Text style={styles.historyDate}>{formatIsoDate(item.createdAt)}</Text>
              </View>
            );
          })
        ) : (
          <Text style={styles.emptyText}>Belum ada riwayat pengajuan izin.</Text>
        )}
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  form: { gap: 13 },
  sectionTitle: { color: '#28354A', fontSize: 16, fontWeight: '800' },
  fieldLabel: { color: '#536176', fontSize: 12, fontWeight: '700' },
  loader: { paddingVertical: 14 },
  emptyText: { color: colors.muted, fontSize: 12, paddingVertical: 6 },
  scheduleChoice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.line },
  scheduleText: { flex: 1, color: '#536176', fontSize: 11, lineHeight: 16 },
  evidenceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, borderWidth: 1, borderStyle: 'dashed', borderColor: '#DCE4E9', borderRadius: 10, backgroundColor: '#F8FAFB' },
  evidenceCopy: { flex: 1, gap: 4 },
  evidenceTitle: { color: '#566478', fontSize: 12, fontWeight: '700' },
  evidenceHint: { color: colors.softMuted, fontSize: 10, lineHeight: 15 },
  preview: { width: '100%', height: 180, borderRadius: 10, backgroundColor: '#EEF2F4' },
  noPhoto: { padding: 13, color: colors.softMuted, borderWidth: 1, borderColor: colors.line, borderRadius: 9, fontSize: 11 },
  error: { color: colors.red, fontSize: 12, fontWeight: '600' },
  historyPanel: { gap: 12 },
  historyRow: { gap: 6, paddingTop: 11, borderTopWidth: 1, borderTopColor: colors.line },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  historyType: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  historyReason: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  historyDate: { color: colors.softMuted, fontSize: 10 },
});
