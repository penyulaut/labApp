import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';

import { AppButton, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';

export default function LoginScreen() {
  const router = useRouter();
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const login = () => {
    if (!identity.trim() || !password) {
      setError('Masukkan NIM/email dan password.');
      return;
    }
    Alert.alert('Mode demo', 'Autentikasi belum tersambung ke backend.');
    router.replace('/');
  };

  return (
    <Page>
      <ScreenHeading eyebrow="LABORATORY PORTAL" title="Selamat datang" subtitle="Masuk untuk mengelola jadwal dan aktivitas laboratorium." onBack={() => router.back()} />
      <Panel style={styles.card}>
        <TextField label="NIM atau Email" value={identity} onChangeText={(value) => { setIdentity(value); setError(''); }} autoCapitalize="none" placeholder="Masukkan NIM atau email" />
        <TextField label="Password" value={password} onChangeText={(value) => { setPassword(value); setError(''); }} secureTextEntry placeholder="Masukkan password" />
        <Pressable onPress={() => router.push('/forgot')}><Text style={styles.link}>Lupa password?</Text></Pressable>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton title="Masuk ke LabAssist" onPress={login} />
        <Text style={styles.or}>Belum punya akun?</Text>
        <AppButton title="Daftar akun asisten" variant="outline" onPress={() => router.push('/register')} />
        <Text style={styles.note}>Demo UI: autentikasi belum terhubung ke server.</Text>
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { gap: 15, marginTop: 6 },
  link: { alignSelf: 'flex-end', color: colors.greenDark, fontSize: 12, fontWeight: '700' },
  error: { color: colors.red, fontSize: 12 },
  or: { color: colors.softMuted, fontSize: 11, textAlign: 'center' },
  note: { color: colors.softMuted, fontSize: 10, lineHeight: 15, textAlign: 'center' },
});
