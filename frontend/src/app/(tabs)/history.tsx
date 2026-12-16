import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ApiError } from '@/api/client';
import { attendanceApi } from '@/api/endpoints';
import { AuthenticatedImage } from '@/components/authenticated-image';
import {
  formatIsoDate,
  formatTimestampTime,
  type AttendanceRecord,
  type BackendScheduleKind,
} from '@/api/types';
import {
  AppButton,
  ChoiceChips,
  Page,
  Panel,
  ScreenHeading,
  StatusPill,
} from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import { picketCheckOutChecklist } from '@/domain/labassist';
import { hasPermission } from '@/domain/permissions';
import { showAlert } from '@/utils/alert';

const MONTH_OPTIONS = [
  'Semua',
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export default function HistoryScreen() {
  const { user, dataVersion } = useLabAssist();
  const currentYear = new Date().getFullYear();
  const yearOptions = [
    'Semua',
    ...Array.from({ length: Math.max(0, currentYear - 1999) }, (_value, index) =>
      String(currentYear - index),
    ),
  ];

  const [kind, setKind] = useState('Semua');
  const [month, setMonth] = useState('Semua');
  const [year, setYear] = useState('Semua');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);
  const [filterPicker, setFilterPicker] = useState<'month' | 'year' | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const canReviewAllAndExport = hasPermission(user, 'manage_settings');

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const monthIndex = MONTH_OPTIONS.indexOf(month);
      const monthParam = monthIndex > 0 ? monthIndex : undefined;
      const yearParam = year !== 'Semua' ? Number(year) : undefined;
      const blob = await attendanceApi.downloadCsv({
        month: monthParam,
        year: yearParam,
      });
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        const suffix =
          monthParam && yearParam
            ? `${yearParam}-${String(monthParam).padStart(2, '0')}`
            : yearParam
              ? `${yearParam}`
              : 'all';
        anchor.download = `labassist-attendance-${suffix}.csv`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(objectUrl);
      } else {
        showAlert('Ekspor CSV tersedia di Web', 'Gunakan versi Web/PWA untuk mengunduh file CSV.');
      }
    } catch (err) {
      showAlert('Gagal ekspor CSV', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setExportingCsv(false);
    }
  };

  const loadHistory = useCallback(
    async (isRefresh = false, silent = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }
      if (!silent) {
        setError('');
      }
      try {
        const kindParam: BackendScheduleKind | undefined =
          kind === 'Piket' ? 'picket' : kind === 'Mengajar' ? 'teaching' : undefined;
        const monthIndex = MONTH_OPTIONS.indexOf(month);
        const monthParam = monthIndex > 0 ? monthIndex : undefined;
        const yearParam = year !== 'Semua' ? Number(year) : undefined;
        const data = await attendanceApi.list({
          kind: kindParam,
          month: monthParam,
          year: yearParam,
        });
        setRecords(data);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat riwayat absensi.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [kind, month, year],
  );

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void loadHistory(false);
    }, [loadHistory, user]),
  );

  useEffect(() => {
    if (!user || dataVersion === 0) return;
    const timer = setTimeout(() => {
      void loadHistory(false, true);
    }, 0);
    return () => clearTimeout(timer);
  }, [dataVersion, loadHistory, user]);

  return (
    <>
      <Page refreshing={refreshing} onRefresh={() => void loadHistory(true)}>
        <ScreenHeading
          eyebrow="REKAP KEHADIRAN"
          title="Riwayat Absensi"
          subtitle="Pantau kehadiran dan aktivitas laboratoriummu."
          action={
            canReviewAllAndExport ? (
              <AppButton
                compact
                variant="outline"
                title={exportingCsv ? 'Mengunduh...' : 'Export CSV'}
                disabled={exportingCsv}
                onPress={() => void handleExportCsv()}
              />
            ) : undefined
          }
        />
        <Panel style={styles.filterPanel}>
          <View style={styles.filterSelectorRow}>
            <FilterButton label="Bulan" value={month} onPress={() => setFilterPicker('month')} />
            <FilterButton label="Tahun" value={year} onPress={() => setFilterPicker('year')} />
            {month !== 'Semua' || year !== 'Semua' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMonth('Semua');
                  setYear('Semua');
                }}
                style={styles.clearFilters}>
                <Text style={styles.clearFiltersText}>Reset</Text>
              </Pressable>
            ) : null}
          </View>
          <ChoiceChips
            label="Aktivitas"
            options={['Semua', 'Piket', 'Mengajar']}
            selected={kind}
            onSelect={setKind}
          />
        </Panel>

        {error ? (
          <Panel style={styles.errorPanel}>
            <Text style={styles.errorText}>{error}</Text>
            <AppButton compact variant="outline" title="Coba lagi" onPress={() => void loadHistory(false)} />
          </Panel>
        ) : null}

        <View style={styles.listHeading}>
          <Text style={styles.listTitle}>Log Kehadiran</Text>
          <Text style={styles.count}>{records.length} aktivitas</Text>
        </View>

        {loading && !records.length ? (
          <ActivityIndicator color={colors.green} style={styles.loader} />
        ) : records.length ? (
          records.map((record) => (
            <ActivityCard
              key={`${record.kind}-${record.id}`}
              record={record}
              onPress={() => setSelectedRecord(record)}
            />
          ))
        ) : (
          <Panel style={styles.empty}>
            <Text style={styles.emptyTitle}>Tidak ada aktivitas pada filter ini.</Text>
            <Text style={styles.emptyText}>Ubah filter atau tarik ke bawah untuk memuat ulang.</Text>
          </Panel>
        )}
      </Page>

      <Modal
        visible={Boolean(selectedRecord)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedRecord(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalContent}>
              {selectedRecord ? (
                <>
                  <Text style={styles.modalEyebrow}>
                    {selectedRecord.kind === 'picket' ? 'PIKET LABORATORIUM' : 'MENGAJAR PRAKTIKUM'}
                  </Text>
                  <Text style={styles.modalTitle}>{selectedRecord.title}</Text>
                  {selectedRecord.userName ? (
                    <Text style={styles.modalDetail}>
                      Petugas: {selectedRecord.userName}
                      {selectedRecord.userNim ? ` (${selectedRecord.userNim})` : ''}
                    </Text>
                  ) : null}
                  <Text style={styles.modalDetail}>{selectedRecord.detail}</Text>
                  <Text style={styles.modalDate}>{formatIsoDate(selectedRecord.checkIn)}</Text>

                  <View style={styles.modalMetaRow}>
                    <Text style={styles.modalMeta}>
                      Masuk {formatTimestampTime(selectedRecord.checkIn)} · Keluar{' '}
                      {formatTimestampTime(selectedRecord.checkOut)}
                    </Text>
                    <StatusPill
                      label={selectedRecord.arrivalStatus === 'late' ? 'Terlambat' : 'Tepat waktu'}
                      tone={selectedRecord.arrivalStatus === 'late' ? 'amber' : 'green'}
                    />
                  </View>

                  {selectedRecord.topic ? (
                    <View style={styles.noteBlock}>
                      <Text style={styles.noteLabel}>
                        {selectedRecord.kind === 'picket' ? 'Log kegiatan' : 'Materi praktikum'}
                      </Text>
                      <Text style={styles.noteValue}>{selectedRecord.topic}</Text>
                    </View>
                  ) : null}

                  {selectedRecord.studentsPresent !== null ? (
                    <View style={styles.noteBlock}>
                      <Text style={styles.noteLabel}>Jumlah mahasiswa hadir</Text>
                      <Text style={styles.noteValue}>{selectedRecord.studentsPresent}</Text>
                    </View>
                  ) : null}

                  {selectedRecord.closingChecklist ? (
                    <View style={styles.noteBlock}>
                      <Text style={styles.noteLabel}>Checklist Kondisi Lab</Text>
                      {[
                        {
                          label: picketCheckOutChecklist[0].label,
                          done: selectedRecord.closingChecklist.ac_projector_off,
                        },
                        {
                          label: picketCheckOutChecklist[1].label,
                          done: selectedRecord.closingChecklist.whiteboard_clean,
                        },
                        {
                          label: picketCheckOutChecklist[2].label,
                          done: selectedRecord.closingChecklist.chairs_tables_neat,
                        },
                        {
                          label: picketCheckOutChecklist[3].label,
                          done: selectedRecord.closingChecklist.lights_off,
                        },
                        {
                          label: picketCheckOutChecklist[4].label,
                          done: selectedRecord.closingChecklist.windows_doors_locked,
                        },
                        {
                          label: picketCheckOutChecklist[5].label,
                          done: selectedRecord.closingChecklist.room_swept,
                        },
                      ].map((row) => (
                        <Text key={row.label} style={styles.checklistResultText}>
                          {row.done ? '✓' : '✕'} {row.label}
                        </Text>
                      ))}
                    </View>
                  ) : null}

                  {selectedRecord.hasTechnicalIssue || selectedRecord.notes ? (
                    <View style={styles.noteBlock}>
                      <Text style={styles.noteLabel}>
                        Kendala teknis{selectedRecord.hasTechnicalIssue ? ' (Dilaporkan)' : ''}
                      </Text>
                      <Text style={styles.noteValue}>
                        {selectedRecord.notes || 'Dilaporkan melalui form utilitas.'}
                      </Text>
                    </View>
                  ) : null}

                  {selectedRecord.hasEquipmentLoan || selectedRecord.equipmentLoanNotes ? (
                    <View style={styles.noteBlock}>
                      <Text style={styles.noteLabel}>
                        Peminjaman / Pengembalian Alat
                        {selectedRecord.hasEquipmentLoan ? ' (Dilaporkan)' : ''}
                      </Text>
                      <Text style={styles.noteValue}>
                        {selectedRecord.equipmentLoanNotes || 'Dilaporkan melalui form utilitas.'}
                      </Text>
                    </View>
                  ) : null}

                  {selectedRecord.futureSuggestions ? (
                    <View style={styles.noteBlock}>
                      <Text style={styles.noteLabel}>Saran</Text>
                      <Text style={styles.noteValue}>{selectedRecord.futureSuggestions}</Text>
                    </View>
                  ) : null}

                  <Text style={styles.photoLabel}>
                    {selectedRecord.kind === 'picket'
                      ? 'Bukti Kehadiran 1 - Datang'
                      : 'Foto Absen Masuk'}
                  </Text>
                  <AuthenticatedImage
                    path={selectedRecord.checkInPhotoUrl}
                    style={styles.photo}
                    contentFit="cover"
                  />

                  {selectedRecord.cleanlinessPhotoUrl ? (
                    <>
                      <Text style={styles.photoLabel}>Bukti Kehadiran 2 - Kebersihan</Text>
                      <AuthenticatedImage
                        path={selectedRecord.cleanlinessPhotoUrl}
                        style={styles.photo}
                        contentFit="cover"
                      />
                    </>
                  ) : null}

                  {selectedRecord.checkOutPhotoUrl ? (
                    <>
                      <Text style={styles.photoLabel}>
                        {selectedRecord.kind === 'picket'
                          ? 'Bukti Kehadiran 3 - Pulang'
                          : 'Foto Absen Keluar'}
                      </Text>
                      <AuthenticatedImage
                        path={selectedRecord.checkOutPhotoUrl}
                        style={styles.photo}
                        contentFit="cover"
                      />
                    </>
                  ) : null}
                </>
              ) : null}
              <AppButton title="Tutup" variant="outline" onPress={() => setSelectedRecord(null)} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={filterPicker !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setFilterPicker(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.filterModalCard}>
            <Text style={styles.modalTitle}>
              {filterPicker === 'month' ? 'Pilih bulan' : 'Pilih tahun'}
            </Text>
            <ScrollView
              style={styles.filterOptionsScroll}
              contentContainerStyle={styles.filterOptions}
              showsVerticalScrollIndicator={false}>
              {(filterPicker === 'month' ? MONTH_OPTIONS : yearOptions).map((option) => {
                const selected = filterPicker === 'month' ? month === option : year === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      if (filterPicker === 'month') setMonth(option);
                      else setYear(option);
                      setFilterPicker(null);
                    }}
                    style={[styles.filterOption, selected && styles.filterOptionSelected]}>
                    <Text style={[styles.filterOptionText, selected && styles.filterOptionTextSelected]}>
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <AppButton
              title="Tutup"
              variant="outline"
              onPress={() => setFilterPicker(null)}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

function FilterButton({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.filterButton}>
      <Text style={styles.filterButtonLabel}>{label}</Text>
      <Text style={styles.filterButtonValue}>{value}</Text>
      <Text style={styles.filterButtonArrow}>⌄</Text>
    </Pressable>
  );
}

function ActivityCard({
  record,
  onPress,
}: {
  record: AttendanceRecord;
  onPress: () => void;
}) {
  const isTeaching = record.kind === 'teaching';
  const arrivalLabel = record.arrivalStatus === 'late' ? 'Terlambat' : 'Tepat waktu';
  const sessionNote =
    record.sessionStatus === 'in_progress'
      ? 'Belum keluar'
      : record.sessionStatus === 'incomplete'
        ? 'Tidak lengkap'
        : formatTimestampTime(record.checkOut);

  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Panel style={styles.activityCard}>
        <View style={[styles.typeIcon, isTeaching && styles.teachingIcon]}>
          <Text style={[styles.typeText, isTeaching && styles.teachingText]}>
            {isTeaching ? 'M' : 'P'}
          </Text>
        </View>
        <View style={styles.activityCopy}>
          <Text style={styles.activityTitle}>{record.title}</Text>
          {record.userName ? (
            <Text style={styles.activityDetail}>
              {record.userName}
              {record.userNim ? ` · ${record.userNim}` : ''}
            </Text>
          ) : null}
          <Text style={styles.activityDetail}>{record.detail}</Text>
          <Text style={styles.activityDate}>{formatIsoDate(record.checkIn)}</Text>
          <Text style={styles.times}>
            Masuk {formatTimestampTime(record.checkIn)} · Keluar {sessionNote}
          </Text>
          <StatusPill
            label={arrivalLabel}
            tone={record.arrivalStatus === 'late' ? 'amber' : 'green'}
          />
        </View>
        <Text style={styles.arrow}>›</Text>
      </Panel>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filterPanel: { gap: 12 },
  filterSelectorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterButton: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: '#FFFFFF' },
  filterButtonLabel: { color: colors.softMuted, fontSize: 10 },
  filterButtonValue: { flex: 1, color: colors.ink, fontSize: 11, fontWeight: '700' },
  filterButtonArrow: { color: colors.muted, fontSize: 14 },
  clearFilters: { paddingHorizontal: 4, paddingVertical: 8 },
  clearFiltersText: { color: colors.greenDark, fontSize: 11, fontWeight: '700' },
  errorPanel: { gap: 10, borderColor: '#F0DCD9', backgroundColor: colors.redSoft },
  errorText: { color: colors.red, fontSize: 12 },
  loader: { paddingVertical: 28 },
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
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(23, 36, 59, 0.45)' },
  modalCard: { maxHeight: '88%', borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: colors.surface, padding: 18 },
  filterModalCard: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 16, padding: 18, borderRadius: 18, backgroundColor: colors.surface },
  filterOptionsScroll: { maxHeight: 330 },
  filterOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterOption: { minWidth: '22%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 9, backgroundColor: '#FFFFFF' },
  filterOptionSelected: { borderColor: '#B7DFD1', backgroundColor: colors.greenSoft },
  filterOptionText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  filterOptionTextSelected: { color: colors.greenDark },
  modalContent: { gap: 12, paddingBottom: 14 },
  modalEyebrow: { color: colors.greenDark, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  modalTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  modalDetail: { color: colors.muted, fontSize: 12 },
  modalDate: { color: colors.softMuted, fontSize: 11 },
  modalMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  modalMeta: { color: '#4F5D71', fontSize: 12, fontWeight: '600' },
  noteBlock: { gap: 4 },
  noteLabel: { color: colors.softMuted, fontSize: 11, fontWeight: '700' },
  noteValue: { color: colors.ink, fontSize: 12, lineHeight: 18 },
  checklistResultText: { color: colors.ink, fontSize: 11, lineHeight: 17 },
  photoLabel: { color: '#536176', fontSize: 12, fontWeight: '700', marginTop: 4 },
  photo: { width: '100%', height: 220, borderRadius: 12, backgroundColor: '#EEF2F4' },
});
