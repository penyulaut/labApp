import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { announcementApi } from '@/api/endpoints';
import { formatIsoDate, getInitials, type ApiAnnouncement } from '@/api/types';
import {
  AppButton,
  Avatar,
  Page,
  Panel,
  ScreenHeading,
  TextField,
} from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import { showAlert } from '@/utils/alert';

export default function AnnouncementsScreen() {
  const router = useRouter();
  const { user, bumpDataVersion } = useLabAssist();
  const [items, setItems] = useState<ApiAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAnnouncements = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const data = await announcementApi.list();
      setItems(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memuat pengumuman.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void loadAnnouncements(false);
    }, [loadAnnouncements, user]),
  );

  const handleCreate = async () => {
    if (title.trim().length < 3 || content.trim().length < 5) {
      showAlert('Data belum lengkap', 'Judul minimal 3 karakter dan isi minimal 5 karakter.');
      return;
    }
    setSubmitting(true);
    try {
      await announcementApi.create({ title: title.trim(), content: content.trim() });
      setTitle('');
      setContent('');
      setShowCreate(false);
      bumpDataVersion();
      await loadAnnouncements(true);
    } catch (err) {
      showAlert('Gagal membuat pengumuman', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = (id: string) => {
    showAlert('Arsipkan pengumuman?', 'Pengumuman ini tidak akan tampil lagi di daftar aktif.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Arsipkan',
        onPress: async () => {
          try {
            await announcementApi.remove(id);
            bumpDataVersion();
            await loadAnnouncements(true);
          } catch (err) {
            showAlert('Gagal mengarsipkan', err instanceof ApiError ? err.message : 'Terjadi kesalahan.');
          }
        },
      },
    ]);
  };

  const isAdmin = user?.role === 'admin';

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadAnnouncements(true)}>
      <ScreenHeading
        eyebrow="INFORMASI LABORATORIUM"
        title="Pengumuman"
        subtitle="Informasi dan agenda terbaru dari Koordinator Laboratorium."
        onBack={() => router.back()}
        action={
          isAdmin ? (
            <AppButton
              compact
              variant="outline"
              title={showCreate ? 'Tutup' : 'Buat'}
              onPress={() => setShowCreate((prev) => !prev)}
            />
          ) : undefined
        }
      />

      {isAdmin && showCreate ? (
        <Panel style={styles.createPanel}>
          <Text style={styles.createTitle}>Pengumuman baru</Text>
          <TextField
            label="Judul"
            value={title}
            onChangeText={setTitle}
            placeholder="Contoh: Rapat Evaluasi Asisten"
          />
          <TextField
            label="Isi pengumuman"
            value={content}
            onChangeText={setContent}
            multiline
            placeholder="Tulis informasi lengkap..."
          />
          <AppButton
            title={submitting ? 'Mengirim...' : 'Terbitkan pengumuman'}
            disabled={submitting}
            onPress={() => void handleCreate()}
          />
        </Panel>
      ) : null}

      {error ? (
        <Panel style={styles.errorPanel}>
          <Text style={styles.errorText}>{error}</Text>
          <AppButton compact variant="outline" title="Coba lagi" onPress={() => void loadAnnouncements(false)} />
        </Panel>
      ) : null}

      {loading && !items.length ? (
        <ActivityIndicator color={colors.green} style={styles.loader} />
      ) : items.length ? (
        items.map((item) => (
          <Panel key={item.id} style={styles.card}>
            <View style={styles.meta}>
              <Text style={styles.tag}>PENGUMUMAN</Text>
              <Text style={styles.date}>{formatIsoDate(item.createdAt)}</Text>
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.content}</Text>
            <View style={styles.authorRow}>
              <Avatar initials={getInitials(item.author)} />
              <View style={styles.authorCopy}>
                <Text style={styles.author}>{item.author}</Text>
                <Text style={styles.role}>
                  {item.role === 'admin' ? 'Koordinator Lab' : 'Asisten Lab'}
                </Text>
              </View>
              {isAdmin ? (
                <AppButton
                  compact
                  variant="danger"
                  title="Arsipkan"
                  onPress={() => handleArchive(item.id)}
                />
              ) : null}
            </View>
          </Panel>
        ))
      ) : (
        <Panel style={styles.empty}>
          <Text style={styles.emptyText}>Belum ada pengumuman aktif saat ini.</Text>
        </Panel>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  createPanel: { gap: 12 },
  createTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  errorPanel: { gap: 10, borderColor: '#F0DCD9', backgroundColor: colors.redSoft },
  errorText: { color: colors.red, fontSize: 12 },
  loader: { paddingVertical: 28 },
  card: { gap: 11 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tag: { paddingHorizontal: 8, paddingVertical: 5, color: '#BD7943', borderRadius: 6, backgroundColor: '#FFF1E5', fontSize: 9, fontWeight: '800' },
  date: { color: colors.softMuted, fontSize: 10 },
  title: { color: '#39465A', fontSize: 15, fontWeight: '800', lineHeight: 21 },
  body: { color: '#7E8A9B', fontSize: 12, lineHeight: 19 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingTop: 11, borderTopWidth: 1, borderTopColor: colors.line },
  authorCopy: { flex: 1 },
  author: { color: '#617085', fontSize: 11, fontWeight: '700' },
  role: { marginTop: 3, color: colors.softMuted, fontSize: 10 },
  empty: { alignItems: 'center', paddingVertical: 24 },
  emptyText: { color: colors.muted, fontSize: 12 },
});
