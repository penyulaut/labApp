import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AppButton, DemoNotice, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors, schedules } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import { formatScheduleDate, picketCheckOutChecklist, validateCheckOut } from '@/domain/labassist';
import type { PicketChecklistItemId } from '@/domain/labassist';

export default function AttendanceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ scheduleId?: string; mode?: string }>();
  const evidenceMode = params.mode === 'evidence';
  const scheduleId = typeof params.scheduleId === 'string' ? params.scheduleId : '';
  const schedule = schedules.find((item) => item.id === scheduleId) ?? schedules[0];
  const { attendance, completeAttendance, setEvidencePhoto } = useLabAssist();
  const isCheckOut = !evidenceMode && attendance[schedule.id] === 'Sudah masuk';
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [photoUri, setPhotoUri] = useState('');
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
  const [technicalIssues, setTechnicalIssues] = useState('');
  const [suggestions, setSuggestions] = useState('');
  const [error, setError] = useState('');
  const isTeaching = schedule.kind === 'Mengajar';

  const capturePhoto = async () => {
    try {
      const picture = await cameraRef.current?.takePictureAsync({ quality: 0.9 });
      if (!picture?.uri) {
        setError('Kamera belum siap. Tunggu pratinjau aktif lalu coba lagi.');
        return;
      }
      const actions =
        picture.width > 1080 ? [{ resize: { width: 1080 } }] : [];
      const compressed = await ImageManipulator.manipulateAsync(picture.uri, actions, {
        compress: 0.75,
        format: ImageManipulator.SaveFormat.JPEG,
      });
      setPhotoUri(compressed.uri);
      setError('');
    } catch (captureError) {
      const message =
        captureError instanceof Error ? captureError.message : 'Foto gagal diambil. Coba lagi.';
      setError(message);
    }
  };

  const submit = () => {
    if (!photoUri) {
      setError('Ambil foto langsung dengan kamera sebelum melanjutkan.');
      return;
    }
    if (evidenceMode) {
      setEvidencePhoto(photoUri);
      router.back();
      return;
    }
    if (isCheckOut) {
      const validationError = validateCheckOut(schedule.kind, {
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

    completeAttendance(
      schedule.id,
      isCheckOut,
      isCheckOut && !isTeaching
        ? { activityLog, checklist: picketChecklist, technicalIssues, suggestions }
        : undefined,
    );
    Alert.alert(
      'Absensi demo berhasil',
      isCheckOut
        ? 'Absen keluar dicatat di sesi aplikasi ini. Foto dan laporan belum diunggah ke server.'
        : 'Absen masuk dicatat di sesi aplikasi ini. Foto belum diunggah ke server.',
      [{ text: 'Selesai', onPress: () => router.back() }],
    );
  };

  const requestCamera = async () => {
    const result = await requestPermission();
    if (!result.granted && !result.canAskAgain) {
      Alert.alert(
        'Izin kamera diperlukan',
        'Aktifkan izin kamera LabAssist melalui pengaturan perangkat.',
        [
          { text: 'Batal', style: 'cancel' },
          { text: 'Buka pengaturan', onPress: () => Linking.openSettings() },
        ],
      );
    }
  };

  return (
    <Page>
      <ScreenHeading
        eyebrow={evidenceMode ? 'BUKTI PENDUKUNG' : 'PRESENSI LANGSUNG'}
        title={evidenceMode ? 'Foto Bukti' : isCheckOut ? 'Absen Keluar' : 'Absen Masuk'}
        subtitle={evidenceMode ? 'Ambil foto dokumen pendukung menggunakan kamera.' : `${schedule.title} · ${formatScheduleDate(schedule.date)}`}
        onBack={() => router.back()}
      />
      <DemoNotice>
        Foto dikompresi di perangkat (maks. lebar 1080 px, JPEG 75%) dan hanya disimpan sementara. Belum ada unggahan backend.
      </DemoNotice>

      <Panel style={styles.cameraPanel}>
        <Text style={styles.cameraTitle}>Verifikasi kehadiran</Text>
        <Text style={styles.cameraSubtitle}>Kamera langsung aktif. Pemilihan foto dari galeri tidak tersedia.</Text>
        <View style={styles.cameraFrame}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.preview} resizeMode="cover" />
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
              <Text style={styles.placeholderText}>Izinkan akses kamera untuk mengambil foto langsung.</Text>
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
            <AppButton title="Ambil ulang" variant="outline" onPress={() => { setPhotoUri(''); setError(''); }} />
            <AppButton title={evidenceMode ? 'Gunakan foto' : isCheckOut ? 'Selesaikan absensi' : 'Gunakan foto'} onPress={submit} />
          </View>
        ) : permission?.granted ? (
          <AppButton title="Ambil foto" onPress={capturePhoto} />
        ) : null}
      </Panel>

      {!evidenceMode ? (
        <Panel style={styles.detailPanel}>
          <Text style={styles.detailTitle}>Detail jadwal</Text>
          <DetailRow label="Aktivitas" value={schedule.title} />
          <DetailRow label="Jadwal" value={`${schedule.startTime}–${schedule.endTime}`} />
          <DetailRow label="Lokasi" value={schedule.location} />
          <DetailRow label="Toleransi" value="15 menit" />
          <Text style={styles.serverNote}>
            Status keterlambatan produksi harus dihitung menggunakan waktu server.
          </Text>
        </Panel>
      ) : null}

      {!evidenceMode && isCheckOut ? (
        <Panel style={styles.formPanel}>
          <Text style={styles.detailTitle}>{isTeaching ? 'Berita Acara Praktikum' : 'Log kegiatan piket'}</Text>
          {isTeaching ? (
            <>
              <TextField label="Pertemuan ke-" value={meetingNumber} onChangeText={setMeetingNumber} keyboardType="number-pad" placeholder="Contoh: 8" />
              <TextField label="Materi praktikum" value={topic} onChangeText={setTopic} multiline placeholder="Materi yang disampaikan (minimal 10 karakter)" />
              <TextField label="Jumlah mahasiswa hadir" value={students} onChangeText={setStudents} keyboardType="number-pad" placeholder="Contoh: 24" />
              <TextField label="Catatan kendala alat (opsional)" value={labNotes} onChangeText={setLabNotes} multiline placeholder="Catatan jika ada" />
            </>
          ) : (
            <>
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
              <TextField label="Log kegiatan piket" value={activityLog} onChangeText={setActivityLog} multiline placeholder="Jelaskan kegiatan yang dilakukan (minimal 10 karakter)" />
              <TextField
                label="Catatan kendala teknis atau alat di lab (opsional)"
                value={technicalIssues}
                onChangeText={setTechnicalIssues}
                multiline
                placeholder="Tuliskan kendala teknis atau kondisi alat, jika ada"
              />
              <TextField
                label="Catatan saran untuk ke depannya (opsional)"
                value={suggestions}
                onChangeText={setSuggestions}
                multiline
                placeholder="Tuliskan saran perbaikan, jika ada"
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
  secureNote: { color: colors.greenDark, fontSize: 11 },
});
