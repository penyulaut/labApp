import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';

import { AppButton, ChoiceChips, DemoNotice, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors, schedules } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import { formatScheduleDate, getScheduleWeekday } from '@/domain/labassist';

const mySchedules = schedules.filter(
  (item) =>
    item.people.includes('Aditya Nugraha') &&
    (getScheduleWeekday(item.date) === 'Senin' || getScheduleWeekday(item.date) === 'Selasa'),
);

export default function LeaveScreen() {
  const router = useRouter();
  const { evidencePhoto, setEvidencePhoto } = useLabAssist();
  const [scheduleId, setScheduleId] = useState('');
  const [leaveType, setLeaveType] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const submit = () => {
    if (!scheduleId || !leaveType) {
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
    const schedule = schedules.find((item) => item.id === scheduleId);
    setEvidencePhoto(null);
    Alert.alert(
      'Pengajuan tersimpan',
      `${leaveType} · ${schedule?.title}\nStatus: Menunggu persetujuan\n\nPengajuan ini hanya disimpan sementara di sesi demo.`,
      [{ text: 'Selesai', onPress: () => router.back() }],
    );
  };

  return (
    <Page>
      <ScreenHeading
        eyebrow="PERMOHONAN KETIDAKHADIRAN"
        title="Izin / Sakit"
        subtitle="Sampaikan ketidakhadiran dan lampirkan bukti."
        onBack={() => router.back()}
      />
      <DemoNotice>Foto bukti hanya tersimpan sementara di memori aplikasi; belum diunggah.</DemoNotice>
      <Panel style={styles.form}>
        <Text style={styles.sectionTitle}>Form pengajuan izin</Text>
        <Text style={styles.fieldLabel}>Jadwal yang tidak dapat dihadiri</Text>
        {mySchedules.map((item) => (
          <View key={item.id} style={styles.scheduleChoice}>
            <Text style={styles.scheduleText}>
              {item.title}{item.className ? ` · ${item.className}` : ''} · {formatScheduleDate(item.date)} · {item.startTime}–{item.endTime}
            </Text>
            <AppButton
              compact
              variant={scheduleId === item.id ? 'primary' : 'outline'}
              title={scheduleId === item.id ? 'Dipilih' : 'Pilih'}
              onPress={() => setScheduleId(item.id)}
            />
          </View>
        ))}
        <ChoiceChips label="Jenis pengajuan" options={['Sakit', 'Izin Akademik', 'Lainnya']} selected={leaveType} onSelect={setLeaveType} />
        <TextField
          label="Keterangan"
          multiline
          value={reason}
          onChangeText={(value) => { setReason(value); setError(''); }}
          placeholder="Jelaskan alasan pengajuan (minimal 10 karakter)"
        />
        <View style={styles.evidenceRow}>
          <View style={styles.evidenceCopy}>
            <Text style={styles.evidenceTitle}>Bukti pendukung</Text>
            <Text style={styles.evidenceHint}>Ambil foto surat atau dokumen dengan kamera.</Text>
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
        <AppButton title="Kirim pengajuan" onPress={submit} />
      </Panel>
      <Panel style={styles.guidelines}>
        <Text style={styles.sectionTitle}>Perlu diketahui</Text>
        <Text style={styles.guideline}>• Pastikan jadwal yang dipilih benar. Pengajuan izin tidak otomatis mengubah jadwal.</Text>
        <Text style={styles.guideline}>• Pengajuan akan ditinjau oleh Koordinator Laboratorium.</Text>
        <Text style={styles.guideline}>• Foto bukti diambil langsung dari kamera, bukan galeri.</Text>
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  form: { gap: 13 },
  sectionTitle: { color: '#28354A', fontSize: 16, fontWeight: '800' },
  fieldLabel: { color: '#536176', fontSize: 12, fontWeight: '700' },
  scheduleChoice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.line },
  scheduleText: { flex: 1, color: '#536176', fontSize: 11, lineHeight: 16 },
  evidenceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, borderWidth: 1, borderStyle: 'dashed', borderColor: '#DCE4E9', borderRadius: 10, backgroundColor: '#F8FAFB' },
  evidenceCopy: { flex: 1, gap: 4 },
  evidenceTitle: { color: '#566478', fontSize: 12, fontWeight: '700' },
  evidenceHint: { color: colors.softMuted, fontSize: 10, lineHeight: 15 },
  preview: { width: '100%', height: 180, borderRadius: 10, backgroundColor: '#EEF2F4' },
  noPhoto: { padding: 13, color: colors.softMuted, borderWidth: 1, borderColor: colors.line, borderRadius: 9, fontSize: 11 },
  error: { color: colors.red, fontSize: 12, fontWeight: '600' },
  guidelines: { gap: 10 },
  guideline: { color: colors.muted, fontSize: 12, lineHeight: 18 },
});
