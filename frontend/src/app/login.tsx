import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { AppButton, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import { hasAnyAdminAccess } from '@/domain/permissions';

export default function LoginScreen() {
  const router = useRouter();
  const { login, sessionNotice, clearSessionNotice } = useLabAssist();
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (!identity.trim() || !password) {
      setError('Masukkan NIM/email dan password.');
      return;
    }
    setSubmitting(true);
    setError('');
    clearSessionNotice();
    try {
      const signedInUser = await login(identity.trim(), password);
      router.replace(hasAnyAdminAccess(signedInUser) && signedInUser.role === 'admin' ? '/admin' : '/(tabs)');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal masuk ke server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Page>
      <ScreenHeading
        eyebrow="LABORATORY PORTAL"
        title="Selamat datang"
        subtitle="Masuk untuk mengelola jadwal dan aktivitas laboratorium."
      />
      <Panel style={styles.card}>
        {sessionNotice ? (
          <View style={styles.sessionBanner}>
            <Text style={styles.sessionBannerText}>{sessionNotice}</Text>
          </View>
        ) : null}
        <TextField
          label="NIM atau Email"
          value={identity}
          onChangeText={(value) => {
            setIdentity(value);
            setError('');
            clearSessionNotice();
          }}
          autoCapitalize="none"
          placeholder="Masukkan NIM atau email"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            setError('');
            clearSessionNotice();
          }}
          secureTextEntry
          placeholder="Masukkan password"
        />
        <Text onPress={() => router.push('/forgot')} style={styles.link}>
          Lupa password?
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton
          title={submitting ? 'Memproses...' : 'Masuk ke LabAssist'}
          disabled={submitting}
          onPress={handleLogin}
        />
        <Text style={styles.or}>Belum punya akun?</Text>
        <AppButton
          title="Daftar akun asisten"
          variant="outline"
          disabled={submitting}
          onPress={() => router.push('/register')}
        />
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { gap: 15, marginTop: 6 },
  sessionBanner: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F3D2A2',
    backgroundColor: colors.amberSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sessionBannerText: {
    color: colors.amber,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  link: { alignSelf: 'flex-end', color: colors.greenDark, fontSize: 12, fontWeight: '700' },
  error: { color: colors.red, fontSize: 12, lineHeight: 17 },
  or: { color: colors.softMuted, fontSize: 11, textAlign: 'center' },
});
