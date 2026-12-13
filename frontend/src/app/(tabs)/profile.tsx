import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { AppButton, Avatar, DemoNotice, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';

export default function ProfileScreen() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const updatePassword = () => {
    if (newPassword.length < 8) {
      Alert.alert('Password belum valid', 'Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Konfirmasi tidak cocok', 'Pastikan password baru dan konfirmasi sama.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    Alert.alert('Demo frontend', 'Validasi berhasil. Penyimpanan password memerlukan backend.');
  };

  return (
    <Page>
      <ScreenHeading
        eyebrow="PENGATURAN AKUN"
        title="Profil Saya"
        subtitle="Kelola informasi pribadi dan keamanan akun."
      />
      <DemoNotice>Profil contoh untuk tampilan aplikasi. Data akun belum disimpan ke server.</DemoNotice>
      <Panel style={styles.profileCard}>
        <View style={styles.cover} />
        <View style={styles.profileInfo}>
          <Avatar initials="AN" large />
          <View style={styles.activeBadge}><View style={styles.activeDot} /><Text style={styles.activeText}>Aktif</Text></View>
          <Text style={styles.name}>Aditya Nugraha</Text>
          <Text style={styles.role}>Asisten Laboratorium · Divisi Jaringan</Text>
          <Text style={styles.memberSince}>Bergabung sejak September 2024</Text>
        </View>
        <ProfileDetail label="NIM" value="2210512048" />
        <ProfileDetail label="Email" value="aditya.nugraha@kampus.ac.id" />
        <ProfileDetail label="Nomor WhatsApp" value="+62 812-3456-7890" />
        <ProfileDetail label="Divisi laboratorium" value="Jaringan Komputer" />
        <ProfileDetail label="Peran" value="Asisten Laboratorium" />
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
        <AppButton title="Simpan password" onPress={updatePassword} />
      </Panel>

      <Panel style={styles.otherPanel}>
        <Text style={styles.sectionTitle}>Lainnya</Text>
        <AppButton title="Panel Koordinator" variant="outline" onPress={() => router.push('/admin')} />
        <AppButton title="Masuk dengan akun lain" variant="outline" onPress={() => router.push('/login')} />
        <AppButton
          title="Keluar dari akun"
          variant="danger"
          onPress={() =>
            Alert.alert('Keluar dari akun?', 'Sesi demo akan diakhiri.', [
              { text: 'Batal', style: 'cancel' },
              { text: 'Keluar', onPress: () => router.push('/login') },
            ])
          }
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
  profileCard: { padding: 0, overflow: 'hidden' },
  cover: { height: 74, backgroundColor: '#218D76' },
  profileInfo: { paddingHorizontal: 17, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  activeBadge: { position: 'absolute', top: 16, right: 15, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12, backgroundColor: colors.greenSoft },
  activeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green },
  activeText: { color: colors.greenDark, fontSize: 10, fontWeight: '700' },
  name: { marginTop: 10, color: colors.ink, fontSize: 17, fontWeight: '800' },
  role: { marginTop: 4, color: colors.muted, fontSize: 12 },
  memberSince: { marginTop: 8, color: colors.softMuted, fontSize: 10 },
  detailRow: { paddingHorizontal: 17, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#F1F3F5' },
  detailLabel: { color: colors.softMuted, fontSize: 10 },
  detailValue: { marginTop: 5, color: '#526075', fontSize: 12, fontWeight: '600' },
  passwordPanel: { gap: 13 },
  sectionTitle: { color: '#28354A', fontSize: 16, fontWeight: '700' },
  otherPanel: { gap: 10 },
});
