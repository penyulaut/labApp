import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { AppButton, ChoiceChips, DemoNotice, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { assistants, colors, schedules } from '@/constants/labassist';
import { formatScheduleDate } from '@/domain/labassist';

export default function SwapScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ scheduleId?: string }>();
  const initialSchedule = useMemo(
    () => schedules.find((item) => item.id === params.scheduleId)?.id ?? '',
    [params.scheduleId],
  );
  const [scheduleId, setScheduleId] = useState(initialSchedule);
  const [substitute, setSubstitute] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const submit = () => {
    if (!scheduleId || !substitute) {
      setError('Pilih jadwal dan asisten pengganti.');
      return;
    }
    if (reason.trim().length < 10) {
      setError('Alasan pengajuan minimal 10 karakter.');
      return;
    }
    const schedule = schedules.find((item) => item.id === scheduleId);
    Alert.alert(
      'Pengajuan tersimpan',
      `${schedule?.title}${schedule?.className ? ` · ${schedule.className}` : ''} · ${schedule ? formatScheduleDate(schedule.date) : ''}\nPengganti: ${substitute}\nStatus: Menunggu pengganti\n\nData ini hanya tersimpan di sesi demo.`,
      [{ text: 'Selesai', onPress: () => router.back() }],
    );
  };

  return (
    <Page>
      <ScreenHeading
        eyebrow="KELOLA PERUBAHAN JADWAL"
        title="Tukar Jadwal"
        subtitle="Pengajuan perlu disetujui asisten pengganti dan Koordinator Lab."
        onBack={() => router.back()}
      />
      <DemoNotice>Pengajuan hanya simulasi frontend dan tidak dikirim kepada asisten lain.</DemoNotice>
      <Panel style={styles.form}>
        <Text style={styles.sectionTitle}>Buat pengajuan</Text>
        <Text style={styles.helper}>Pilih jadwal yang ingin ditukar.</Text>
        {schedules.map((item) => (
          <View key={item.id} style={styles.scheduleChoice}>
            <View style={styles.choiceText}>
              <Text style={styles.scheduleTitle}>
                {item.title}{item.className ? ` · ${item.className}` : ''}
              </Text>
              <Text style={styles.scheduleDetail}>
                {formatScheduleDate(item.date)} · {item.startTime}–{item.endTime}
              </Text>
            </View>
            <AppButton
              compact
              variant={scheduleId === item.id ? 'primary' : 'outline'}
              title={scheduleId === item.id ? 'Dipilih' : 'Pilih'}
              onPress={() => setScheduleId(item.id)}
            />
          </View>
        ))}
        <ChoiceChips label="Asisten pengganti" options={assistants} selected={substitute} onSelect={setSubstitute} />
        <TextField
          label="Alasan pengajuan"
          multiline
          value={reason}
          onChangeText={(value) => { setReason(value); setError(''); }}
          placeholder="Jelaskan alasan pertukaran (minimal 10 karakter)"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton title="Kirim pengajuan" onPress={submit} />
      </Panel>
      <Panel style={styles.process}>
        <Text style={styles.sectionTitle}>Alur persetujuan</Text>
        <Text style={styles.step}>1. Menunggu pengganti</Text>
        <Text style={styles.step}>2. Menunggu persetujuan admin</Text>
        <Text style={styles.step}>3. Disetujui atau ditolak</Text>
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  form: { gap: 13 },
  sectionTitle: { color: '#28354A', fontSize: 16, fontWeight: '800' },
  helper: { color: colors.muted, fontSize: 12 },
  scheduleChoice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line },
  choiceText: { flex: 1, gap: 4 },
  scheduleTitle: { color: '#465469', fontSize: 11, fontWeight: '700' },
  scheduleDetail: { color: colors.softMuted, fontSize: 10 },
  error: { color: colors.red, fontSize: 12, fontWeight: '600' },
  process: { gap: 12 },
  step: { paddingVertical: 9, color: colors.muted, borderTopWidth: 1, borderTopColor: colors.line, fontSize: 12 },
});
