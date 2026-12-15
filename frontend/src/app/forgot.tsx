import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { ApiError } from '@/api/client';
import { authApi } from '@/api/endpoints';
import { AppButton, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';
import { showAlert } from '@/utils/alert';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const sendRequest = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Masukkan alamat email yang benar.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const result = await authApi.forgotPassword(email.trim().toLowerCase());
      if (result.resetToken) {
        setToken(result.resetToken);
      }
      setResetMode(true);
      showAlert(
        'Permintaan dikirim',
        result.message || 'Jika email terdaftar, instruksi reset password telah dikirim.',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengirim permintaan reset.');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmReset = async () => {
    if (token.trim().length < 20) {
      setError('Masukkan token reset yang valid.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password baru minimal 8 karakter.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const result = await authApi.resetPassword({ token: token.trim(), password: newPassword });
      showAlert(
        'Password diperbarui',
        result.message || 'Silakan masuk menggunakan password baru Anda.',
        [{ text: 'Masuk', onPress: () => router.replace('/login') }],
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mereset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Page>
      <ScreenHeading
        eyebrow="BANTUAN AKUN"
        title="Reset password"
        subtitle="Masukkan email terdaftar untuk menerima token reset password."
        onBack={() => router.back()}
      />
      <Panel style={styles.card}>
        {!resetMode ? (
          <>
            <TextField
              label="Email terdaftar"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setError('');
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="nama@kampus.ac.id"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <AppButton
              title={submitting ? 'Mengirim...' : 'Kirim instruksi reset'}
              disabled={submitting}
              onPress={sendRequest}
            />
            <Pressable
              onPress={() => {
                setResetMode(true);
                setError('');
              }}>
              <Text style={styles.switchLink}>Sudah punya token reset? Masukkan di sini</Text>
            </Pressable>
          </>
        ) : (
          <>
            <TextField
              label="Token reset"
              value={token}
              onChangeText={(value) => {
                setToken(value);
                setError('');
              }}
              autoCapitalize="none"
              placeholder="Tempel token reset dari email"
            />
            <TextField
              label="Password baru"
              value={newPassword}
              onChangeText={(value) => {
                setNewPassword(value);
                setError('');
              }}
              secureTextEntry
              placeholder="Minimal 8 karakter"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <AppButton
              title={submitting ? 'Menyimpan...' : 'Simpan password baru'}
              disabled={submitting}
              onPress={confirmReset}
            />
            <Pressable
              onPress={() => {
                setResetMode(false);
                setError('');
              }}>
              <Text style={styles.switchLink}>Kirim ulang email reset</Text>
            </Pressable>
          </>
        )}
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { gap: 15 },
  error: { color: colors.red, fontSize: 12, lineHeight: 17 },
  switchLink: { color: colors.greenDark, fontSize: 12, fontWeight: '700', textAlign: 'center' },
});
