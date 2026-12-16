import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ApiError } from '@/api/client';
import { announcementApi } from '@/api/endpoints';
import {
  formatIsoDate,
  formatTimestampTime,
  getInitials,
  type AnnouncementComment,
  type ApiAnnouncement,
} from '@/api/types';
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
import { hasPermission } from '@/domain/permissions';
import { showAlert } from '@/utils/alert';

export default function AnnouncementsScreen() {
  const router = useRouter();
  const { user, dataVersion, bumpDataVersion } = useLabAssist();
  const [items, setItems] = useState<ApiAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const expandedIdsRef = useRef<Record<string, boolean>>({});
  const [commentsById, setCommentsById] = useState<Record<string, AnnouncementComment[]>>({});
  const [loadingComments, setLoadingComments] = useState<Record<string, boolean>>({});
  const [draftById, setDraftById] = useState<Record<string, string>>({});
  const [postingId, setPostingId] = useState<string | null>(null);

  useEffect(() => {
    expandedIdsRef.current = expandedIds;
  }, [expandedIds]);

  const loadComments = useCallback(async (announcementId: string, silent = false) => {
    if (!silent) {
      setLoadingComments((current) => ({ ...current, [announcementId]: true }));
    }
    try {
      const list = await announcementApi.listComments(announcementId);
      setCommentsById((current) => ({ ...current, [announcementId]: list }));
    } catch (err) {
      if (!silent) {
        showAlert(
          'Gagal memuat komentar',
          err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
        );
      }
    } finally {
      if (!silent) {
        setLoadingComments((current) => ({ ...current, [announcementId]: false }));
      }
    }
  }, []);

  const loadAnnouncements = useCallback(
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
        const data = await announcementApi.list();
        setItems(data);

        const openIds = Object.keys(expandedIdsRef.current).filter(
          (id) => expandedIdsRef.current[id],
        );
        if (openIds.length) {
          await Promise.all(openIds.map((id) => loadComments(id, true)));
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat pengumuman.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [loadComments],
  );

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void loadAnnouncements(false);
    }, [loadAnnouncements, user]),
  );

  useEffect(() => {
    if (!user || dataVersion === 0) return;
    const timer = setTimeout(() => {
      void loadAnnouncements(false, true);
    }, 0);
    return () => clearTimeout(timer);
  }, [dataVersion, loadAnnouncements, user]);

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
      showAlert(
        'Gagal membuat pengumuman',
        err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
      );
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
            showAlert(
              'Gagal mengarsipkan',
              err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
            );
          }
        },
      },
    ]);
  };

  const toggleComments = (id: string) => {
    const nextOpen = !expandedIds[id];
    setExpandedIds((current) => ({ ...current, [id]: nextOpen }));
    if (nextOpen) {
      void loadComments(id, Boolean(commentsById[id]));
    }
  };

  const submitComment = async (announcementId: string) => {
    const text = (draftById[announcementId] || '').trim();
    if (!text) return;

    setPostingId(announcementId);
    try {
      const created = await announcementApi.createComment(announcementId, text);
      setDraftById((current) => ({ ...current, [announcementId]: '' }));
      setCommentsById((current) => ({
        ...current,
        [announcementId]: [...(current[announcementId] ?? []), created],
      }));
      setItems((current) =>
        current.map((item) =>
          item.id === announcementId
            ? { ...item, commentCount: (item.commentCount ?? 0) + 1 }
            : item,
        ),
      );
      bumpDataVersion();
    } catch (err) {
      showAlert(
        'Gagal mengirim komentar',
        err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
      );
    } finally {
      setPostingId(null);
    }
  };

  const deleteComment = (announcementId: string, commentId: string) => {
    showAlert('Hapus komentar?', 'Komentar ini akan dihapus secara permanen.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        onPress: async () => {
          try {
            await announcementApi.deleteComment(announcementId, commentId);
            setCommentsById((current) => ({
              ...current,
              [announcementId]: (current[announcementId] ?? []).filter(
                (comment) => comment.id !== commentId,
              ),
            }));
            setItems((current) =>
              current.map((item) =>
                item.id === announcementId
                  ? { ...item, commentCount: Math.max(0, (item.commentCount ?? 1) - 1) }
                  : item,
              ),
            );
            bumpDataVersion();
          } catch (err) {
            showAlert(
              'Gagal menghapus komentar',
              err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
            );
          }
        },
      },
    ]);
  };

  const canManageAnnouncements = hasPermission(user, 'manage_announcements');

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadAnnouncements(true)}>
      <ScreenHeading
        eyebrow="INFORMASI LABORATORIUM"
        title="Pengumuman"
        subtitle="Informasi dan agenda terbaru dari Koordinator Laboratorium."
        onBack={() => router.back()}
        action={
          canManageAnnouncements ? (
            <AppButton
              compact
              variant="outline"
              title={showCreate ? 'Tutup' : 'Buat'}
              onPress={() => setShowCreate((prev) => !prev)}
            />
          ) : undefined
        }
      />

      {canManageAnnouncements && showCreate ? (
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
          <AppButton
            compact
            variant="outline"
            title="Coba lagi"
            onPress={() => void loadAnnouncements(false)}
          />
        </Panel>
      ) : null}

      {loading && !items.length ? (
        <ActivityIndicator color={colors.green} style={styles.loader} />
      ) : items.length ? (
        items.map((item) => {
          const isExpanded = Boolean(expandedIds[item.id]);
          const comments = commentsById[item.id] ?? [];
          const count = isExpanded ? comments.length : (item.commentCount ?? 0);
          const loadingList = Boolean(loadingComments[item.id]);
          const draft = draftById[item.id] ?? '';

          return (
            <Panel key={item.id} style={styles.card}>
              <View style={styles.meta}>
                <Text style={styles.tag}>PENGUMUMAN</Text>
                <Text style={styles.date}>{formatIsoDate(item.createdAt)}</Text>
              </View>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.content}</Text>
              <View style={styles.authorRow}>
                <Avatar
                  initials={getInitials(item.author)}
                  avatarUrl={item.authorAvatarUrl}
                />
                <View style={styles.authorCopy}>
                  <Text style={styles.author}>{item.author}</Text>
                  <Text style={styles.role}>
                    {item.role === 'admin' ? 'Koordinator Lab' : 'Asisten Lab'}
                  </Text>
                </View>
                {canManageAnnouncements ? (
                  <AppButton
                    compact
                    variant="danger"
                    title="Arsipkan"
                    onPress={() => handleArchive(item.id)}
                  />
                ) : null}
              </View>

              <View style={styles.commentFooter}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleComments(item.id)}
                  style={styles.commentToggle}>
                  <Text style={styles.commentToggleText}>
                    💬 {count} Komentar {isExpanded ? '▴' : '▾'}
                  </Text>
                </Pressable>
              </View>

              {isExpanded ? (
                <View style={styles.commentSection}>
                  {loadingList && !comments.length ? (
                    <ActivityIndicator color={colors.green} style={styles.commentLoader} />
                  ) : comments.length ? (
                    comments.map((comment) => {
                      const canDelete = canManageAnnouncements || comment.userId === user?.id;
                      return (
                        <View key={comment.id} style={styles.commentItem}>
                          <Avatar
                            initials={getInitials(comment.author)}
                            avatarUrl={comment.avatarUrl}
                          />
                          <View style={styles.commentBubble}>
                            <View style={styles.commentHeader}>
                              <Text style={styles.commentAuthor}>{comment.author}</Text>
                              {comment.role === 'admin' ? (
                                <Text style={styles.commentRoleBadge}>Koordinator</Text>
                              ) : null}
                              <Text style={styles.commentTime}>
                                {formatTimestampTime(comment.createdAt)}
                              </Text>
                            </View>
                            <Text style={styles.commentText}>{comment.content}</Text>
                            {canDelete ? (
                              <Pressable
                                onPress={() => deleteComment(item.id, comment.id)}
                                style={styles.commentDeleteBtn}>
                                <Text style={styles.commentDeleteText}>Hapus</Text>
                              </Pressable>
                            ) : null}
                          </View>
                        </View>
                      );
                    })
                  ) : (
                    <Text style={styles.noComments}>
                      Belum ada komentar. Jadilah yang pertama berkomentar!
                    </Text>
                  )}

                  <View style={styles.composerRow}>
                    <Avatar
                      initials={getInitials(user?.name || 'LA')}
                      avatarUrl={user?.avatarUrl}
                    />
                    <TextInput
                      value={draft}
                      onChangeText={(value) =>
                        setDraftById((current) => ({ ...current, [item.id]: value }))
                      }
                      placeholder="Tulis komentar..."
                      placeholderTextColor={colors.softMuted}
                      multiline
                      style={styles.commentInput}
                    />
                    <AppButton
                      compact
                      title={postingId === item.id ? '...' : 'Kirim'}
                      disabled={postingId === item.id || !draft.trim()}
                      onPress={() => void submitComment(item.id)}
                    />
                  </View>
                </View>
              ) : null}
            </Panel>
          );
        })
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
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    color: '#BD7943',
    borderRadius: 6,
    backgroundColor: '#FFF1E5',
    fontSize: 9,
    fontWeight: '800',
  },
  date: { color: colors.softMuted, fontSize: 10 },
  title: { color: '#39465A', fontSize: 15, fontWeight: '800', lineHeight: 21 },
  body: { color: '#7E8A9B', fontSize: 12, lineHeight: 19 },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  authorCopy: { flex: 1 },
  author: { color: '#617085', fontSize: 11, fontWeight: '700' },
  role: { marginTop: 3, color: colors.softMuted, fontSize: 10 },
  commentFooter: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F3F5',
  },
  commentToggle: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  commentToggleText: {
    color: colors.greenDark,
    fontSize: 12,
    fontWeight: '700',
  },
  commentSection: {
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F3F5',
  },
  commentLoader: { paddingVertical: 10 },
  commentItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  commentBubble: {
    flex: 1,
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#F3F6F9',
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  commentAuthor: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  commentRoleBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: colors.greenSoft,
    color: colors.greenDark,
    fontSize: 9,
    fontWeight: '700',
  },
  commentTime: { color: colors.softMuted, fontSize: 10, marginLeft: 'auto' },
  commentText: { color: '#3B485D', fontSize: 12, lineHeight: 17 },
  commentDeleteBtn: { alignSelf: 'flex-end', paddingTop: 2 },
  commentDeleteText: { color: colors.red, fontSize: 10, fontWeight: '700' },
  noComments: { color: colors.softMuted, fontSize: 11, paddingVertical: 4 },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 6,
  },
  commentInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 96,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#E3E8EE',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    color: colors.ink,
    fontSize: 13,
  },
  empty: { alignItems: 'center', paddingVertical: 24 },
  emptyText: { color: colors.muted, fontSize: 12 },
});
