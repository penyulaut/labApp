import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { ApiError } from "@/api/client";
import { authApi, pushApi } from "@/api/endpoints";
import { compressPhotoUnderLimit } from "@/api/photo";
import {
  getWebPushStatus,
  subscribeWebPush,
  unsubscribeWebPush,
} from "@/api/push";
import { formatIsoDate, getInitials } from "@/api/types";
import { hasAnyAdminAccess, getRoleBadgeLabel } from "@/domain/permissions";
import {
  AppButton,
  Avatar,
  Page,
  Panel,
  ScreenHeading,
  TextField,
} from "@/components/labassist-ui";
import { colors } from "@/constants/labassist";
import { useLabAssist } from "@/context/labassist-context";
import { showAlert } from "@/utils/alert";

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout, refreshUser, updateUser, bumpDataVersion } = useLabAssist();
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [pushStatus, setPushStatus] = useState<{
    supported: boolean;
    permission: string;
    subscribed: boolean;
  }>({ supported: false, permission: "default", subscribed: false });
  const [pushBusy, setPushBusy] = useState(false);

  const loadPushStatus = useCallback(async () => {
    const next = await getWebPushStatus();
    setPushStatus(next);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadPushStatus();
    }, [loadPushStatus]),
  );

  const togglePush = async () => {
    setPushBusy(true);
    try {
      if (pushStatus.subscribed) {
        await unsubscribeWebPush();
        showAlert("Notifikasi dimatikan", "Perangkat ini tidak lagi menerima push notification.");
      } else {
        await subscribeWebPush();
        showAlert(
          "Notifikasi aktif",
          "Pengumuman baru & pengingat piket H-1 jam 21:00 akan dikirim ke perangkat ini.",
        );
      }
      await loadPushStatus();
    } catch (err) {
      showAlert(
        "Gagal mengatur notifikasi",
        err instanceof Error ? err.message : "Periksa izin notifikasi browser.",
      );
    } finally {
      setPushBusy(false);
    }
  };

  const testPush = async () => {
    setPushBusy(true);
    try {
      const result = await pushApi.test();
      showAlert(
        result.sent > 0 ? "Tes notifikasi dikirim" : "Tidak ada langganan aktif",
        result.sent > 0
          ? "Periksa panel notifikasi perangkat Anda."
          : "Aktifkan notifikasi terlebih dahulu pada perangkat ini.",
      );
    } catch (err) {
      showAlert(
        "Gagal mengirim tes",
        err instanceof ApiError ? err.message : "Terjadi kesalahan.",
      );
    } finally {
      setPushBusy(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshUser();
    setRefreshing(false);
  };

  const updatePassword = async () => {
    if (!currentPassword) {
      showAlert("Password saat ini kosong", "Masukkan password saat ini.");
      return;
    }
    if (newPassword.length < 8) {
      showAlert("Password belum valid", "Password baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      showAlert(
        "Konfirmasi tidak cocok",
        "Pastikan password baru dan konfirmasi sama.",
      );
      return;
    }
    setSavingPassword(true);
    try {
      const result = await authApi.changePassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showAlert(
        "Berhasil",
        result.message || "Password berhasil diperbarui.",
      );
    } catch (err) {
      showAlert(
        "Gagal mengubah password",
        err instanceof ApiError ? err.message : "Terjadi kesalahan.",
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    showAlert("Keluar dari akun?", "Sesi akun ini akan diakhiri.", [
      { text: "Batal", style: "cancel" },
      {
        text: "Keluar",
        onPress: async () => {
          await logout();
          router.replace("/login");
        },
      },
    ]);
  };

  const handlePickAvatar = () => {
    if (Platform.OS !== "web") {
      router.push({ pathname: "/attendance", params: { mode: "avatar" } });
      return;
    }
    if (typeof document === "undefined") return;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      void (async () => {
        setUploadingAvatar(true);
        const tempUrl = URL.createObjectURL(file);
        try {
          const compressed = await compressPhotoUnderLimit(tempUrl);
          const updated = await authApi.uploadAvatar(compressed);
          await updateUser(updated);
          bumpDataVersion();
          showAlert("Foto profil diperbarui", "Foto profil Anda sudah disimpan.");
        } catch (err) {
          showAlert(
            "Gagal mengunggah foto",
            err instanceof Error ? err.message : "Terjadi kesalahan.",
          );
        } finally {
          URL.revokeObjectURL(tempUrl);
          setUploadingAvatar(false);
        }
      })();
    };
    input.click();
  };

  const handleRemoveAvatar = () => {
    showAlert("Hapus foto profil?", "Foto profil akan dikembalikan ke inisial.", [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        onPress: async () => {
          setUploadingAvatar(true);
          try {
            const updated = await authApi.deleteAvatar();
            await updateUser(updated);
            bumpDataVersion();
          } catch (err) {
            showAlert(
              "Gagal menghapus foto",
              err instanceof ApiError ? err.message : "Terjadi kesalahan.",
            );
          } finally {
            setUploadingAvatar(false);
          }
        },
      },
    ]);
  };

  const roleLabel = user?.isSuperAdmin
    ? "Superadmin Laboratorium"
    : hasAnyAdminAccess(user) && getRoleBadgeLabel(user) !== "Asisten"
      ? `${getRoleBadgeLabel(user)} Laboratorium`
      : "Asisten Laboratorium";
  const statusLabel =
    user?.status === "active"
      ? "Aktif"
      : user?.status === "pending"
        ? "Menunggu"
        : "Nonaktif";

  return (
    <Page refreshing={refreshing} onRefresh={() => void handleRefresh()}>
      <ScreenHeading
        eyebrow="PENGATURAN AKUN"
        title="Profil Saya"
        subtitle="Kelola informasi pribadi dan keamanan akun."
      />
      <Panel style={styles.profileCard}>
        <View style={styles.cover} />
        <View style={styles.profileInfo}>
          <Avatar
            initials={getInitials(user?.name || "LA")}
            avatarUrl={user?.avatarUrl}
            large
          />
          <View style={styles.activeBadge}>
            <View style={styles.activeDot} />
            <Text style={styles.activeText}>{statusLabel}</Text>
          </View>
          <Text style={styles.name}>{user?.name || "—"}</Text>
          <Text style={styles.role}>
            {roleLabel} · {user?.division || "—"}
          </Text>
          {user?.createdAt ? (
            <Text style={styles.memberSince}>
              Bergabung {formatIsoDate(user.createdAt)}
            </Text>
          ) : null}
          <View style={styles.avatarActions}>
            <AppButton
              compact
              variant="outline"
              title={uploadingAvatar ? "Memproses..." : "Ubah foto profil"}
              disabled={uploadingAvatar}
              onPress={handlePickAvatar}
            />
            {user?.avatarUrl ? (
              <AppButton
                compact
                variant="danger"
                title="Hapus foto"
                disabled={uploadingAvatar}
                onPress={handleRemoveAvatar}
              />
            ) : null}
          </View>
        </View>
        <ProfileDetail label="NIM" value={user?.nim || "—"} />
        <ProfileDetail label="Email" value={user?.email || "—"} />
        <ProfileDetail label="Nomor WhatsApp" value={user?.phone || "—"} />
        <ProfileDetail
          label="Divisi laboratorium"
          value={user?.division || "—"}
        />
        <ProfileDetail label="Peran" value={roleLabel} />
      </Panel>

      <Panel style={styles.passwordPanel}>
        <Text style={styles.sectionTitle}>Ubah password</Text>
        <TextField
          label="Password saat ini"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          placeholder="Masukkan password saat ini"
        />
        <TextField
          label="Password baru"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          placeholder="Minimal 8 karakter"
        />
        <TextField
          label="Konfirmasi password baru"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          placeholder="Ulangi password baru"
        />
        <AppButton
          title={savingPassword ? "Menyimpan..." : "Simpan password"}
          disabled={savingPassword}
          onPress={updatePassword}
        />
      </Panel>

      <Panel style={styles.otherPanel}>
        <Text style={styles.sectionTitle}>Notifikasi Push</Text>
        {pushStatus.supported ? (
          <>
            <Text style={styles.pushNote}>
              Status:{" "}
              {pushStatus.subscribed
                ? "Aktif (Pengumuman baru & pengingat piket jam 21:00 H-1)"
                : "Belum aktif di perangkat ini"}
            </Text>
            <View style={styles.avatarActions}>
              <AppButton
                compact
                variant={pushStatus.subscribed ? "outline" : "primary"}
                title={
                  pushBusy
                    ? "Memproses..."
                    : pushStatus.subscribed
                      ? "Matikan notifikasi"
                      : "Aktifkan notifikasi"
                }
                disabled={pushBusy}
                onPress={() => void togglePush()}
              />
              {pushStatus.subscribed ? (
                <AppButton
                  compact
                  variant="outline"
                  title="Tes notifikasi"
                  disabled={pushBusy}
                  onPress={() => void testPush()}
                />
              ) : null}
            </View>
          </>
        ) : (
          <Text style={styles.pushNote}>
            Untuk menerima notifikasi di iPhone, tambahkan website ini ke Home Screen (Safari → Share → Add to Home Screen) lalu buka dari ikon LabInfor.
          </Text>
        )}
      </Panel>

      <Panel style={styles.otherPanel}>
        <Text style={styles.sectionTitle}>Lainnya</Text>
        {hasAnyAdminAccess(user) ? (
          <AppButton
            title="Panel Pengurus"
            variant="outline"
            onPress={() => router.push("/admin")}
          />
        ) : null}
        <AppButton
          title="Keluar dari akun"
          variant="danger"
          onPress={handleLogout}
        />
      </Panel>
    </Page>
  );
}

function ProfileDetail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  profileCard: { padding: 0, overflow: "hidden" },
  cover: { height: 74, backgroundColor: "#218D76" },
  profileInfo: {
    paddingHorizontal: 17,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  activeBadge: {
    position: "absolute",
    top: 16,
    right: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: colors.greenSoft,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.green,
  },
  activeText: { color: colors.greenDark, fontSize: 10, fontWeight: "700" },
  name: { marginTop: 10, color: colors.ink, fontSize: 17, fontWeight: "800" },
  role: { marginTop: 4, color: colors.muted, fontSize: 12 },
  memberSince: { marginTop: 8, color: colors.softMuted, fontSize: 10 },
  avatarActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  detailRow: {
    paddingHorizontal: 17,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F3F5",
  },
  detailLabel: { color: colors.softMuted, fontSize: 10 },
  detailValue: {
    marginTop: 5,
    color: "#526075",
    fontSize: 12,
    fontWeight: "600",
  },
  passwordPanel: { gap: 13 },
  sectionTitle: { color: "#28354A", fontSize: 16, fontWeight: "700" },
  otherPanel: { gap: 10 },
  pushNote: { color: colors.muted, fontSize: 12, lineHeight: 17 },
});
