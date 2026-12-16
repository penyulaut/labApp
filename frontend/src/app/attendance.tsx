import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ApiError } from '@/api/client';
import { attendanceApi, authApi, scheduleApi, utilityApi } from '@/api/endpoints';
import { compressPhotoUnderLimit } from '@/api/photo';
import type { ApiSchedule, BackendScheduleKind, UtilityLink } from '@/api/types';
import { AppButton, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import {
  formatScheduleDate,
  picketCheckOutChecklist,
  validateCheckOut,
  type PicketChecklistItemId,
} from '@/domain/labassist';
import { showAlert } from '@/utils/alert';

export default function AttendanceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ scheduleId?: string; kind?: string; mode?: string }>();
  const evidenceMode = params.mode === 'evidence';
  const avatarMode = params.mode === 'avatar';
  const captureOnlyMode = evidenceMode || avatarMode;
  const scheduleId = typeof params.scheduleId === 'string' ? params.scheduleId : '';
  const paramKind =
    params.kind === 'picket' || params.kind === 'teaching'
      ? (params.kind as BackendScheduleKind)
      : undefined;

  const { selectedSchedule, setEvidencePhoto, updateUser, bumpDataVersion } = useLabAssist();
  const [schedule, setSchedule] = useState<ApiSchedule | null>(() => {
    if (captureOnlyMode) return null;
    if (selectedSchedule && (!scheduleId || selectedSchedule.id === scheduleId)) {
      return selectedSchedule;
    }
    return null;
  });
  const [loadingSchedule, setLoadingSchedule] = useState(
    !captureOnlyMode && !schedule && Boolean(scheduleId),
  );

  const isWeb = Platform.OS === 'web';
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [photoUri, setPhotoUri] = useState('');
  const [cleanlinessPhotoUri, setCleanlinessPhotoUri] = useState('');
  const [capturing, setCapturing] = useState(false);
  const [capturingCleanliness, setCapturingCleanliness] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [utilities, setUtilities] = useState<UtilityLink[]>([]);

  const [activityLog, setActivityLog] = useState('');
  const [meetingNumber, setMeetingNumber] = useState('');
  const [topic, setTopic] = useState('');
  const [students, setStudents] = useState('');
  const [labNotes, setLabNotes] = useState('');
  const [picketChecklist, setPicketChecklist] = useState<Record<PicketChecklistItemId, boolean>>({
    acAndProjectorOff: false,
    whiteboardClean: false,
    chairsAndTablesTidy: false,
    lightsOff: false,
    windowsAndDoorsLocked: false,
    roomSweptAndClean: false,
  });
  const [hasTechnicalIssue, setHasTechnicalIssue] = useState(false);
  const [technicalIssues, setTechnicalIssues] = useState('');
  const [hasEquipmentLoan, setHasEquipmentLoan] = useState(false);
  const [equipmentLoanNotes, setEquipmentLoanNotes] = useState('');
  const [suggestions, setSuggestions] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (captureOnlyMode || schedule || !scheduleId) {
      return;
    }
    let active = true;
    (async () => {
      try {
        const list = await scheduleApi.list(paramKind ? { kind: paramKind } : undefined);
        const match = list.find(
          (item) => item.id === scheduleId && (!paramKind || item.kind === paramKind),
        );
        if (active) {
          setSchedule(match ?? null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat detail jadwal.');
        }
      } finally {
        if (active) {
          setLoadingSchedule(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [captureOnlyMode, paramKind, schedule, scheduleId]);

  const isCheckOut = !captureOnlyMode && schedule?.sessionStatus === 'in_progress';
  const isTeaching = schedule?.kind === 'teaching';
  const isPicketSession = !captureOnlyMode && !isTeaching;

  useEffect(() => {
    if (!isCheckOut || isTeaching) return;
    let active = true;
    utilityApi
      .list()
      .then((list) => {
        if (active) setUtilities(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isCheckOut, isTeaching]);

  const technicalIssueUtility = utilities.find(
    (item) => item.formKind === 'technical_issue' && Boolean(item.url),
  );
  const equipmentLoanUtility = utilities.find(
    (item) => item.formKind === 'equipment_loan' && Boolean(item.url),
  );

  const openFormUrl = (url: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    void Linking.openURL(url);
  };

  const processWebFile = async (file: File, target: 'main' | 'cleanliness') => {
    if (target === 'cleanliness') setCapturingCleanliness(true);
    else setCapturing(true);
    setError('');
    const tempUrl = URL.createObjectURL(file);
    try {
      const compressedUri = await compressPhotoUnderLimit(tempUrl);
      if (target === 'cleanliness') setCleanlinessPhotoUri(compressedUri);
      else setPhotoUri(compressedUri);
    } catch (captureError) {
      const message =
        captureError instanceof Error ? captureError.message : 'Foto gagal diproses. Coba lagi.';
      setError(message);
    } finally {
      URL.revokeObjectURL(tempUrl);
      if (target === 'cleanliness') setCapturingCleanliness(false);
      else setCapturing(false);
    }
  };

  const openWebCamera = (target: 'main' | 'cleanliness' = 'main') => {
    if (typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', evidenceMode || target === 'cleanliness' ? 'environment' : 'user');
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) {
        void processWebFile(file, target);
      }
    };
    input.click();
  };

  const capturePhoto = async (target: 'main' | 'cleanliness' = 'main') => {
    if (target === 'cleanliness') setCapturingCleanliness(true);
    else setCapturing(true);
    setError('');
    try {
      const picture = await cameraRef.current?.takePictureAsync({ quality: 0.9 });
      if (!picture?.uri) {
        setError('Kamera belum siap. Tunggu pratinjau aktif lalu coba lagi.');
        return;
      }
      const compressedUri = await compressPhotoUnderLimit(picture.uri, picture.width);
      if (target === 'cleanliness') setCleanlinessPhotoUri(compressedUri);
      else setPhotoUri(compressedUri);
    } catch (captureError) {
      const message =
        captureError instanceof Error ? captureError.message : 'Foto gagal diambil. Coba lagi.';
      setError(message);
    } finally {
      if (target === 'cleanliness') setCapturingCleanliness(false);
      else setCapturing(false);
    }
  };

  const submit = async () => {
    if (!photoUri) {
      setError(
        isCheckOut && isPicketSession
          ? 'Ambil foto Bukti Kehadiran 3 - Pulang terlebih dahulu.'
          : isPicketSession
            ? 'Ambil foto Bukti Kehadiran 1 - Datang terlebih dahulu.'
            : 'Ambil foto langsung dengan kamera sebelum melanjutkan.',
      );
      return;
    }
    if (evidenceMode) {
      setEvidencePhoto(photoUri);
      router.back();
      return;
    }
    if (avatarMode) {
      setSubmitting(true);
      setError('');
      try {
        const updated = await authApi.uploadAvatar(photoUri);
        await updateUser(updated);
        bumpDataVersion();
        showAlert('Foto profil diperbarui', 'Foto profil Anda sudah disimpan.', [
          { text: 'Selesai', onPress: () => router.back() },
        ]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengunggah foto profil.');
      } finally {
        setSubmitting(false);
      }
      return;
    }
    if (!schedule) {
      setError('Detail jadwal tidak ditemukan. Kembali lalu pilih jadwal ulang.');
      return;
    }

    if (isCheckOut) {
      if (isPicketSession && !cleanlinessPhotoUri) {
        setError('Ambil foto Bukti Kehadiran 2 - Kebersihan sebelum menyelesaikan absensi.');
        return;
      }
      const validationError = validateCheckOut(isTeaching ? 'Mengajar' : 'Piket', {
        activityLog,
        meetingNumber,
        topic,
        students,
      });
      if (validationError) {
        setError(validationError);
        return;
      }
    }

    setSubmitting(true);
    setError('');
    try {
      if (!isCheckOut) {
        const result = await attendanceApi.checkIn(schedule.kind, schedule.id, photoUri);
        bumpDataVersion();
        const statusInfo =
          result.arrivalStatus === 'late' ? 'Status kedatangan: Terlambat' : 'Status kedatangan: Tepat waktu';
        showAlert('Absen masuk berhasil', statusInfo, [
          { text: 'Selesai', onPress: () => router.back() },
        ]);
      } else if (isTeaching) {
        await attendanceApi.checkOutTeaching(schedule.id, photoUri, {
          meetingNumber: Number(meetingNumber),
          topicTaught: topic,
          studentsPresent: Number(students),
          labNotes,
        });
        bumpDataVersion();
        showAlert('Absen keluar berhasil', 'Berita Acara Praktikum dan foto telah tersimpan.', [
          { text: 'Selesai', onPress: () => router.back() },
        ]);
      } else {
        await attendanceApi.checkOutPicket(schedule.id, photoUri, cleanlinessPhotoUri, {
          activityLog,
          checklist: picketChecklist,
          hasTechnicalIssue,
          technicalIssues,
          hasEquipmentLoan,
          equipmentLoanNotes,
          suggestions,
        });
        bumpDataVersion();
        showAlert('Absen keluar berhasil', 'Checklist, 3 bukti kehadiran, dan log piket telah tersimpan.', [
          { text: 'Selesai', onPress: () => router.back() },
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim absensi ke server.');
    } finally {
      setSubmitting(false);
    }
  };

  const requestCamera = async () => {
    const result = await requestPermission();
    if (!result.granted && !result.canAskAgain) {
      showAlert(
        'Izin kamera diperlukan',
        'Aktifkan izin kamera LabAssist melalui pengaturan perangkat.',
        [
          { text: 'Batal', style: 'cancel' },
          { text: 'Buka pengaturan', onPress: () => Linking.openSettings() },
        ],
      );
    }
  };

  if (loadingSchedule) {
    return (
      <Page>
        <ScreenHeading
          eyebrow="PRESENSI LANGSUNG"
          title="Memuat jadwal..."
          onBack={() => router.back()}
        />
        <ActivityIndicator color={colors.green} style={styles.loader} />
      </Page>
    );
  }

  return (
    <Page>
      <ScreenHeading
        eyebrow={avatarMode ? 'FOTO PROFIL' : evidenceMode ? 'BUKTI PENDUKUNG' : 'PRESENSI LANGSUNG'}
        title={avatarMode ? 'Foto Profil' : evidenceMode ? 'Foto Bukti' : isCheckOut ? 'Absen Keluar' : 'Absen Masuk'}
        subtitle={
          avatarMode
            ? 'Ambil foto untuk foto profil Anda.'
            : evidenceMode
              ? 'Ambil foto dokumen pendukung menggunakan kamera.'
              : schedule
                ? `${schedule.title}${schedule.className ? ` · ${schedule.className}` : ''} · ${formatScheduleDate(schedule.date)}`
                : 'Jadwal tidak ditemukan.'
        }
        onBack={() => router.back()}
      />

      <Panel style={styles.cameraPanel}>
        <Text style={styles.cameraTitle}>
          {avatarMode
            ? 'Foto Profil'
            : evidenceMode
              ? 'Foto Bukti'
              : isPicketSession && isCheckOut
                ? 'Bukti Kehadiran 3 - Pulang'
                : isPicketSession
                  ? 'Bukti Kehadiran 1 - Datang'
                  : 'Verifikasi kehadiran'}
        </Text>
        <Text style={styles.cameraSubtitle}>
          {isPicketSession && isCheckOut
            ? 'Lab tutup min pukul 17:00, memastikan ruangan bersih dan semua alat lab dalam kondisi mati (kecuali server).'
            : isPicketSession
              ? 'Asisten Lab diharapkan datang pukul 07:30. Foto otomatis dikompresi di bawah 500 KB.'
              : 'Kamera langsung aktif. Foto otomatis dikompresi di bawah 500 KB sebelum diunggah.'}
        </Text>
        <View style={styles.cameraFrame}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.preview} resizeMode="cover" />
          ) : isWeb ? (
            <View style={styles.cameraPlaceholder}>
              <Text style={styles.cameraIcon}>◉</Text>
              <Text style={styles.placeholderTitle}>Ambil foto langsung</Text>
              <Text style={styles.placeholderText}>
                Ketuk tombol di bawah untuk membuka kamera perangkat.
              </Text>
            </View>
          ) : permission?.granted ? (
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing={evidenceMode ? 'back' : 'front'}
            />
          ) : (
            <View style={styles.cameraPlaceholder}>
              <Text style={styles.cameraIcon}>◉</Text>
              <Text style={styles.placeholderTitle}>Kamera belum diaktifkan</Text>
              <Text style={styles.placeholderText}>
                Izinkan akses kamera untuk mengambil foto langsung.
              </Text>
              <AppButton title="Aktifkan kamera" onPress={requestCamera} />
              {permission && !permission.granted && !permission.canAskAgain ? (
                <Pressable onPress={() => Linking.openSettings()} style={styles.settingsLink}>
                  <Text style={styles.settingsText}>Buka pengaturan aplikasi</Text>
                </Pressable>
              ) : null}
            </View>
          )}
          {photoUri ? (
            <View style={styles.previewLabel}>
              <Text style={styles.previewLabelText}>PRATINJAU FOTO</Text>
            </View>
          ) : null}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {photoUri ? (
          <View style={styles.buttonRow}>
            <AppButton
              title="Ambil ulang"
              variant="outline"
              disabled={submitting}
              onPress={() => {
                setPhotoUri('');
                setError('');
              }}
            />
            <AppButton
              title={
                submitting
                  ? 'Mengunggah...'
                  : avatarMode
                    ? 'Simpan foto profil'
                    : evidenceMode
                      ? 'Gunakan foto'
                      : isCheckOut
                        ? 'Selesaikan absensi'
                        : 'Kirim absen masuk'
              }
              disabled={submitting || (!captureOnlyMode && !schedule)}
              onPress={() => void submit()}
            />
          </View>
        ) : isWeb ? (
          <AppButton
            title={capturing ? 'Memproses foto...' : 'Buka kamera & ambil foto'}
            disabled={capturing}
            onPress={() => openWebCamera('main')}
          />
        ) : permission?.granted ? (
          <AppButton
            title={capturing ? 'Memproses foto...' : 'Ambil foto'}
            disabled={capturing}
            onPress={() => void capturePhoto('main')}
          />
        ) : null}
      </Panel>

      {!captureOnlyMode && schedule ? (
        <Panel style={styles.detailPanel}>
          <Text style={styles.detailTitle}>Detail jadwal</Text>
          <DetailRow label="Aktivitas" value={schedule.title} />
          <DetailRow label="Jadwal" value={`${schedule.startTime}–${schedule.endTime}`} />
          <DetailRow label="Lokasi" value={schedule.location} />
          {schedule.className ? <DetailRow label="Kelas" value={schedule.className} /> : null}
          {schedule.lecturer ? <DetailRow label="Dosen" value={schedule.lecturer} /> : null}
          <Text style={styles.serverNote}>
            Status keterlambatan dihitung otomatis menggunakan waktu server.
          </Text>
        </Panel>
      ) : null}

      {!captureOnlyMode && isCheckOut && schedule ? (
        <Panel style={styles.formPanel}>
          <Text style={styles.detailTitle}>
            {isTeaching ? 'Berita Acara Praktikum' : 'Log kegiatan piket'}
          </Text>
          {isTeaching ? (
            <>
              <TextField
                label="Pertemuan ke-"
                value={meetingNumber}
                onChangeText={setMeetingNumber}
                keyboardType="number-pad"
                placeholder="Contoh: 8"
              />
              <TextField
                label="Materi praktikum"
                value={topic}
                onChangeText={setTopic}
                multiline
                placeholder="Materi yang disampaikan (minimal 10 karakter)"
              />
              <TextField
                label="Jumlah mahasiswa hadir"
                value={students}
                onChangeText={setStudents}
                keyboardType="number-pad"
                placeholder="Contoh: 24"
              />
              <TextField
                label="Catatan kendala alat (opsional)"
                value={labNotes}
                onChangeText={setLabNotes}
                multiline
                placeholder="Catatan jika ada"
              />
            </>
          ) : (
            <>
              <View style={styles.checklist}>
                <Text style={styles.checklistTitle}>Bukti Kehadiran 2 - Kebersihan *</Text>
                <Text style={styles.checklistHint}>
                  Bukti diharapkan menunjukkan keadaan lab sudah bersih (disapu, dirapihkan, dilap).
                </Text>
                {cleanlinessPhotoUri ? (
                  <Image
                    source={{ uri: cleanlinessPhotoUri }}
                    style={styles.cleanlinessPreview}
                    resizeMode="cover"
                  />
                ) : null}
                <AppButton
                  variant="outline"
                  title={
                    capturingCleanliness
                      ? 'Memproses foto...'
                      : cleanlinessPhotoUri
                        ? 'Ambil ulang foto kebersihan'
                        : 'Ambil foto Bukti Kebersihan'
                  }
                  disabled={capturingCleanliness || submitting}
                  onPress={() =>
                    isWeb
                      ? openWebCamera('cleanliness')
                      : void capturePhoto('cleanliness')
                  }
                />
              </View>

              <View style={styles.checklist}>
                <Text style={styles.checklistTitle}>Checklist kondisi laboratorium</Text>
                <Text style={styles.checklistHint}>Centang kondisi yang sudah dipastikan.</Text>
                {picketCheckOutChecklist.map((item) => {
                  const checked = picketChecklist[item.id];
                  return (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      key={item.id}
                      onPress={() =>
                        setPicketChecklist((current) => ({
                          ...current,
                          [item.id]: !current[item.id],
                        }))
                      }
                      style={styles.checklistItem}>
                      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                        {checked ? <Text style={styles.checkboxMark}>✓</Text> : null}
                      </View>
                      <Text style={styles.checklistLabel}>{item.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.optionalFormBlock}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: hasTechnicalIssue }}
                  onPress={() => setHasTechnicalIssue((prev) => !prev)}
                  style={styles.checklistItem}>
                  <View style={[styles.checkbox, hasTechnicalIssue && styles.checkboxChecked]}>
                    {hasTechnicalIssue ? <Text style={styles.checkboxMark}>✓</Text> : null}
                  </View>
                  <Text style={styles.checklistLabel}>
                    Ada catatan kendala teknis / kerusakan alat (opsional)
                  </Text>
                </Pressable>
                {hasTechnicalIssue ? (
                  <View style={styles.conditionalBox}>
                    <TextField
                      label="Catatan kendala teknis"
                      value={technicalIssues}
                      onChangeText={setTechnicalIssues}
                      multiline
                      placeholder="Tuliskan kendala teknis atau kondisi alat yang bermasalah"
                    />
                    {technicalIssueUtility?.url ? (
                      <AppButton
                        compact
                        variant="outline"
                        title={`Isi Form: ${technicalIssueUtility.title} ↗`}
                        onPress={() => openFormUrl(technicalIssueUtility.url)}
                      />
                    ) : (
                      <Text style={styles.checklistHint}>
                        Link form kendala teknis dapat diatur pada menu Utilitas.
                      </Text>
                    )}
                  </View>
                ) : null}
              </View>

              <View style={styles.optionalFormBlock}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: hasEquipmentLoan }}
                  onPress={() => setHasEquipmentLoan((prev) => !prev)}
                  style={styles.checklistItem}>
                  <View style={[styles.checkbox, hasEquipmentLoan && styles.checkboxChecked]}>
                    {hasEquipmentLoan ? <Text style={styles.checkboxMark}>✓</Text> : null}
                  </View>
                  <Text style={styles.checklistLabel}>
                    Ada catatan peminjaman / pengembalian alat (opsional)
                  </Text>
                </Pressable>
                {hasEquipmentLoan ? (
                  <View style={styles.conditionalBox}>
                    <TextField
                      label="Catatan peminjaman / pengembalian alat"
                      value={equipmentLoanNotes}
                      onChangeText={setEquipmentLoanNotes}
                      multiline
                      placeholder="Tuliskan nama alat, peminjam, atau status pengembalian"
                    />
                    {equipmentLoanUtility?.url ? (
                      <AppButton
                        compact
                        variant="outline"
                        title={`Isi Form: ${equipmentLoanUtility.title} ↗`}
                        onPress={() => openFormUrl(equipmentLoanUtility.url)}
                      />
                    ) : (
                      <Text style={styles.checklistHint}>
                        Link form peminjaman alat dapat diatur pada menu Utilitas.
                      </Text>
                    )}
                  </View>
                ) : null}
              </View>

              <TextField
                label="Log kegiatan piket"
                value={activityLog}
                onChangeText={setActivityLog}
                multiline
                placeholder="Jelaskan kegiatan yang dilakukan (minimal 10 karakter)"
              />
              <TextField
                label="Saran untuk ke depannya (opsional)"
                value={suggestions}
                onChangeText={setSuggestions}
                multiline
                placeholder="Tuliskan saran perbaikan laboratorium, jika ada"
              />
            </>
          )}
          <Text style={styles.secureNote}>✓ Foto absensi hanya melalui kamera, bukan galeri.</Text>
        </Panel>
      ) : null}
    </Page>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { paddingVertical: 32 },
  cameraPanel: { gap: 10 },
  cameraTitle: { color: '#28354A', fontSize: 16, fontWeight: '800' },
  cameraSubtitle: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  cameraFrame: { height: 330, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#1D2734' },
  preview: { width: '100%', height: '100%' },
  cameraPlaceholder: { alignItems: 'center', gap: 10, paddingHorizontal: 20 },
  cameraIcon: { color: '#C1D9D1', fontSize: 35 },
  placeholderTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  placeholderText: { color: '#C5CDD5', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  settingsLink: { padding: 8 },
  settingsText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  previewLabel: { position: 'absolute', right: 10, bottom: 10, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 5, backgroundColor: '#152130B8' },
  previewLabelText: { color: '#FFFFFF', fontSize: 9, fontWeight: '700', letterSpacing: 0.4 },
  error: { color: colors.red, fontSize: 12, fontWeight: '600', lineHeight: 18 },
  buttonRow: { flexDirection: 'row', gap: 8 },
  detailPanel: { gap: 2 },
  detailTitle: { marginBottom: 8, color: '#28354A', fontSize: 15, fontWeight: '800' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#F1F3F5' },
  rowLabel: { color: colors.softMuted, fontSize: 11 },
  rowValue: { flex: 1, color: '#4F5D71', fontSize: 11, fontWeight: '600', textAlign: 'right' },
  serverNote: { marginTop: 9, color: colors.muted, fontSize: 10, lineHeight: 15 },
  formPanel: { gap: 13 },
  checklist: { gap: 7 },
  checklistTitle: { color: '#536176', fontSize: 12, fontWeight: '700' },
  checklistHint: { color: colors.softMuted, fontSize: 11 },
  checklistItem: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkbox: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
  },
  checkboxChecked: { borderColor: colors.green, backgroundColor: colors.green },
  checkboxMark: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  checklistLabel: { flex: 1, color: '#536176', fontSize: 12, lineHeight: 17 },
  cleanlinessPreview: {
    width: '100%',
    height: 190,
    borderRadius: 11,
    backgroundColor: '#EEF2F4',
  },
  optionalFormBlock: { gap: 8 },
  conditionalBox: {
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBE6D8',
    backgroundColor: '#F5FBF8',
    padding: 11,
  },
  secureNote: { color: colors.greenDark, fontSize: 11 },
});
