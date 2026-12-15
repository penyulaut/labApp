import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { assistantApi, scheduleApi, swapApi } from '@/api/endpoints';
import {
  formatIsoDate,
  formatSwapStatus,
  type ApiSchedule,
  type AssistantOption,
  type SwapRequestItem,
} from '@/api/types';
import {
  AppButton,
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

export default function SwapScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ assignmentId?: string; kind?: string }>();
  const { user, selectedSchedule, dataVersion, bumpDataVersion } = useLabAssist();

  const initialKey = useMemo(() => {
    if (params.assignmentId && params.kind) {
      return `${params.kind}-${params.assignmentId}`;
    }
    if (selectedSchedule) {
      return `${selectedSchedule.kind}-${selectedSchedule.assignmentId}`;
    }
    return '';
  }, [params.assignmentId, params.kind, selectedSchedule]);

  const [schedules, setSchedules] = useState<ApiSchedule[]>([]);
  const [assistants, setAssistants] = useState<AssistantOption[]>([]);
  const [swaps, setSwaps] = useState<SwapRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedKey, setSelectedKey] = useState(initialKey);
  const [substituteId, setSubstituteId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const loadData = useCallback(
    async (isRefresh = false, silent = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }
      try {
        const [scheduleList, assistantList, swapList] = await Promise.all([
          scheduleApi.list(),
          assistantApi.list(),
          swapApi.list(),
        ]);
        setSchedules(scheduleList);
        setAssistants(assistantList.filter((item) => item.id !== user?.id));
        setSwaps(swapList);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat data tukar jadwal.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id],
  );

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

  const incomingSwaps = useMemo(
    () =>
      swaps.filter(
        (item) => item.substituteId === user?.id && item.status === 'pending_substitute',
      ),
    [swaps, user?.id],
  );

  const submit = async () => {
    const schedule = eligibleSchedules.find(
      (item) => `${item.kind}-${item.assignmentId}` === selectedKey,
    );
    if (!schedule || !substituteId) {
      setError('Pilih jadwal dan asisten pengganti.');
      return;
    }
    if (reason.trim().length < 10) {
      setError('Alasan pengajuan minimal 10 karakter.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await swapApi.create({
        scheduleType: schedule.kind,
        requesterAssignmentId: schedule.assignmentId,
        substituteId,
        reason,
      });
      setSelectedKey('');
      setSubstituteId(null);
      setReason('');
      bumpDataVersion();
      await loadData(true);
      showAlert(
        'Pengajuan terkirim',
        'Permintaan tukar jadwal telah dikirim ke asisten pengganti.',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengirim pengajuan tukar jadwal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubstituteDecision = async (swapId: string, approve: boolean) => {
    setDecidingId(swapId);
    try {
      await swapApi.substituteDecision(swapId, approve);
      bumpDataVersion();
      await loadData(true);
      showAlert(
        approve ? 'Permintaan disetujui' : 'Permintaan ditolak',
        approve
          ? 'Permintaan diteruskan ke Koordinator Lab untuk persetujuan akhir.'
          : 'Permintaan tukar jadwal telah ditolak.',
      );
    } catch (err) {
      showAlert('Gagal memproses', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadData(true)}>
      <ScreenHeading
        eyebrow="KELOLA PERUBAHAN JADWAL"
        title="Tukar Jadwal"
        subtitle="Pengajuan perlu disetujui asisten pengganti dan Koordinator Lab."
        onBack={() => router.back()}
      />

      {incomingSwaps.length ? (
        <Panel style={styles.incomingPanel}>
          <Text style={styles.sectionTitle}>Permintaan Masuk (Sebagai Pengganti)</Text>
          {incomingSwaps.map((item) => (
            <View key={item.id} style={styles.swapRow}>
              <Text style={styles.swapTitle}>
                Dari {item.requesterName} ·{' '}
                {item.scheduleType === 'picket' ? 'Piket' : 'Mengajar'}
              </Text>
              <Text style={styles.swapReason}>{item.reason}</Text>
              <Text style={styles.swapDate}>{formatIsoDate(item.createdAt)}</Text>
              <View style={styles.actions}>
                <AppButton
                  compact
                  variant="danger"
                  title="Tolak"
                  disabled={decidingId === item.id}
                  onPress={() => void handleSubstituteDecision(item.id, false)}
                />
                <AppButton
                  compact
                  title="Setujui"
                  disabled={decidingId === item.id}
                  onPress={() => void handleSubstituteDecision(item.id, true)}
                />
              </View>
            </View>
          ))}
        </Panel>
      ) : null}

      <Panel style={styles.form}>
        <Text style={styles.sectionTitle}>Buat pengajuan</Text>
        <Text style={styles.helper}>Pilih jadwal yang ingin ditukar.</Text>
        {loading && !schedules.length ? (
          <ActivityIndicator color={colors.green} style={styles.loader} />
        ) : eligibleSchedules.length ? (
          eligibleSchedules.map((item) => {
            const key = `${item.kind}-${item.assignmentId}`;
            return (
              <View key={key} style={styles.scheduleChoice}>
                <View style={styles.choiceText}>
                  <Text style={styles.scheduleTitle}>
                    {item.title}
                    {item.className ? ` · ${item.className}` : ''}
                  </Text>
                  <Text style={styles.scheduleDetail}>
                    {formatScheduleDate(item.date)} · {item.startTime}–{item.endTime} ·{' '}
                    {item.location}
                  </Text>
                </View>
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
          <Text style={styles.emptyText}>Tidak ada jadwal mendatang yang bisa ditukar.</Text>
        )}

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Asisten pengganti</Text>
          {assistants.length ? (
            <View style={styles.chipRow}>
              {assistants.map((assistant) => {
                const selected = substituteId === assistant.id;
                return (
                  <Pressable
                    key={assistant.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setSubstituteId(assistant.id);
                      setError('');
                    }}
                    style={[styles.choiceChip, selected && styles.choiceChipSelected]}>
                    <Text style={[styles.choiceTextChip, selected && styles.choiceTextSelected]}>
                      {assistant.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Text style={styles.emptyText}>Belum ada daftar asisten aktif.</Text>
          )}
        </View>

        <TextField
          label="Alasan pengajuan"
          multiline
          value={reason}
          onChangeText={(value) => {
            setReason(value);
            setError('');
          }}
          placeholder="Jelaskan alasan pertukaran (minimal 10 karakter)"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton
          title={submitting ? 'Mengirim...' : 'Kirim pengajuan'}
          disabled={submitting}
          onPress={() => void submit()}
        />
      </Panel>

      <Panel style={styles.process}>
        <Text style={styles.sectionTitle}>Riwayat Tukar Jadwal</Text>
        {swaps.length ? (
          swaps.map((item) => {
            const pill = formatSwapStatus(item.status);
            return (
              <View key={item.id} style={styles.swapRow}>
                <View style={styles.swapHeader}>
                  <Text style={styles.swapTitle}>
                    {item.requesterName} → {item.substituteName}
                  </Text>
                  <StatusPill label={pill.label} tone={pill.tone} />
                </View>
                <Text style={styles.swapReason}>
                  {item.scheduleType === 'picket' ? 'Piket' : 'Mengajar'} · {item.reason}
                </Text>
                <Text style={styles.swapDate}>{formatIsoDate(item.createdAt)}</Text>
              </View>
            );
          })
        ) : (
          <Text style={styles.emptyText}>Belum ada riwayat pengajuan tukar jadwal.</Text>
        )}
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  incomingPanel: { gap: 12, borderColor: '#B7DFD1', backgroundColor: '#F5FBF8' },
  form: { gap: 13 },
  sectionTitle: { color: '#28354A', fontSize: 16, fontWeight: '800' },
  helper: { color: colors.muted, fontSize: 12 },
  loader: { paddingVertical: 14 },
  emptyText: { color: colors.muted, fontSize: 12, paddingVertical: 4 },
  scheduleChoice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line },
  choiceText: { flex: 1, gap: 4 },
  scheduleTitle: { color: '#465469', fontSize: 11, fontWeight: '700' },
  scheduleDetail: { color: colors.softMuted, fontSize: 10 },
  field: { gap: 7 },
  fieldLabel: { color: '#536176', fontSize: 12, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  choiceTextChip: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  choiceTextSelected: { color: colors.greenDark },
  error: { color: colors.red, fontSize: 12, fontWeight: '600' },
  process: { gap: 12 },
  swapRow: { gap: 6, paddingTop: 11, borderTopWidth: 1, borderTopColor: colors.line },
  swapHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  swapTitle: { flex: 1, color: colors.ink, fontSize: 12, fontWeight: '700' },
  swapReason: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  swapDate: { color: colors.softMuted, fontSize: 10 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
