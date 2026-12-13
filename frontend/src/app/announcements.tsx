import { StyleSheet, Text, View } from 'react-native';

import { Avatar, Page, Panel, ScreenHeading } from '@/components/labassist-ui';
import { announcements, colors } from '@/constants/labassist';
import { useRouter } from 'expo-router';

export default function AnnouncementsScreen() {
  const router = useRouter();
  return (
    <Page>
      <ScreenHeading
        eyebrow="INFORMASI LABORATORIUM"
        title="Pengumuman"
        subtitle="Informasi dan agenda terbaru dari Koordinator Laboratorium."
        onBack={() => router.back()}
      />
      {announcements.map((item) => (
        <Panel key={item.title} style={styles.card}>
          <View style={styles.meta}>
            <Text style={styles.tag}>{item.tag}</Text>
            <Text style={styles.date}>{item.date}</Text>
          </View>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.body}>{item.body}</Text>
          <View style={styles.authorRow}>
            <Avatar initials={item.author === 'Admin Lab' ? 'AL' : 'MK'} />
            <View>
              <Text style={styles.author}>{item.author}</Text>
              <Text style={styles.role}>{item.role}</Text>
            </View>
          </View>
        </Panel>
      ))}
      <Panel style={styles.reminder}>
        <Text style={styles.reminderTitle}>Pengingat penting</Text>
        <Text style={styles.body}>
          Jangan lupa melengkapi BAP setelah setiap sesi praktikum. Laporan yang lengkap membantu proses rekapitulasi bulanan.
        </Text>
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { gap: 11 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tag: { paddingHorizontal: 8, paddingVertical: 5, color: '#BD7943', borderRadius: 6, backgroundColor: '#FFF1E5', fontSize: 9, fontWeight: '800' },
  date: { color: colors.softMuted, fontSize: 10 },
  title: { color: '#39465A', fontSize: 15, fontWeight: '800', lineHeight: 21 },
  body: { color: '#7E8A9B', fontSize: 12, lineHeight: 19 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingTop: 11, borderTopWidth: 1, borderTopColor: colors.line },
  author: { color: '#617085', fontSize: 11, fontWeight: '700' },
  role: { marginTop: 3, color: colors.softMuted, fontSize: 10 },
  reminder: { gap: 8, backgroundColor: '#F7FAF9' },
  reminderTitle: { color: colors.greenDark, fontSize: 14, fontWeight: '800' },
});
