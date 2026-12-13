import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppButton, ChoiceChips, DemoNotice, Page, Panel, ScreenHeading, StatusPill } from '@/components/labassist-ui';
import { colors, schedules } from '@/constants/labassist';
import type { ScheduleKind } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import { formatScheduleDate, getScheduleDateBadge, getScheduleWeekday } from '@/domain/labassist';

const days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];

export default function ScheduleScreen() {
  const router = useRouter();
  const [kind, setKind] = useState<ScheduleKind>('Piket');
  const [day, setDay] = useState('Senin');
  const { attendance } = useLabAssist();
  const filtered = schedules.filter((item) => item.kind === kind && getScheduleWeekday(item.date) === day);

  return (
    <Page>
      <ScreenHeading
        eyebrow="PERENCANAAN AKTIVITAS"
        title="Jadwal Saya"
        subtitle="Jadwal piket dan pendampingan praktikum dalam satu tempat."
      />
      <DemoNotice>Jadwal ini adalah data contoh dan belum tersinkron dengan Koordinator Lab.</DemoNotice>
      <Panel style={styles.panel}>
        <ChoiceChips label="Jenis jadwal" options={['Piket', 'Mengajar']} selected={kind} onSelect={(value) => setKind(value as ScheduleKind)} />
        <ChoiceChips label="Hari" options={days} selected={day} onSelect={setDay} />
        <Text style={styles.semester}>Semester Genap 2024/2025 · Data contoh</Text>
      </Panel>

      {filtered.length ? (
        filtered.map((item) => {
          const state = attendance[item.id];
          const checkedIn = state === 'Sudah masuk';
          const completed = state === 'Selesai';
          const dateBadge = getScheduleDateBadge(item.date);
          return (
            <Panel key={item.id} style={styles.scheduleCard}>
              <View style={styles.dateBadge}>
                <Text style={styles.dateNumber}>{dateBadge.day}</Text>
                <Text style={styles.dateMonth}>{dateBadge.month}</Text>
              </View>
              <View style={styles.cardContent}>
                <View style={styles.titleRow}>
                  <Text style={styles.title}>{item.title}</Text>
                  <StatusPill label={state || item.status} tone={checkedIn ? 'green' : completed ? 'gray' : 'amber'} />
                </View>
                <Text style={styles.detail}>{formatScheduleDate(item.date)}</Text>
                <Text style={styles.detail}>{item.startTime}–{item.endTime} · {item.location}</Text>
                <Text style={styles.detail}>
                  {item.className ? `${item.className} · ` : ''}Asisten: {item.people}
                </Text>
                {item.lecturer ? <Text style={styles.detail}>Dosen: {item.lecturer}</Text> : null}
                <View style={styles.actions}>
                  <AppButton
                    compact
                    variant="outline"
                    title="Ajukan tukar"
                    onPress={() =>
                      router.push({ pathname: '/swap', params: { scheduleId: item.id } })
                    }
                  />
                  <AppButton
                    compact
                    title={completed ? 'Selesai' : checkedIn ? 'Absen keluar' : 'Absensi'}
                    disabled={completed}
                    onPress={() =>
                      router.push({ pathname: '/attendance', params: { scheduleId: item.id } })
                    }
                  />
                </View>
              </View>
            </Panel>
          );
        })
      ) : (
        <Panel style={styles.empty}>
          <Text style={styles.emptyTitle}>Belum ada jadwal {kind.toLowerCase()} hari {day}</Text>
          <Text style={styles.emptyText}>Pilih hari lain untuk melihat jadwal contoh.</Text>
        </Panel>
      )}
      <Pressable onPress={() => router.push('/leave')} style={styles.leaveLink}>
        <Text style={styles.leaveLinkText}>Tidak bisa hadir? Ajukan izin / sakit →</Text>
      </Pressable>
    </Page>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 16 },
  semester: { color: colors.softMuted, fontSize: 11 },
  scheduleCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 13 },
  dateBadge: { width: 45, height: 52, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 11, backgroundColor: '#F1F8F5' },
  dateNumber: { color: colors.greenDark, fontSize: 17, fontWeight: '800' },
  dateMonth: { color: '#7C988C', fontSize: 9, fontWeight: '700' },
  cardContent: { flex: 1, gap: 8 },
  titleRow: { alignItems: 'flex-start', gap: 7 },
  title: { color: '#344156', fontSize: 14, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 },
  empty: { alignItems: 'center', gap: 7, paddingVertical: 28 },
  emptyTitle: { color: '#4A586D', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 11, textAlign: 'center' },
  leaveLink: { alignSelf: 'center', padding: 8 },
  leaveLinkText: { color: colors.greenDark, fontSize: 12, fontWeight: '700' },
});
