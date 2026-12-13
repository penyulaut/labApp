import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import { AppButton, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');

  const send = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      Alert.alert('Email belum valid', 'Masukkan alamat email yang benar.');
      return;
    }
    Alert.alert('Mode demo', 'Pengiriman instruksi reset password memerlukan layanan backend.');
  };

  return (
    <Page>
      <ScreenHeading eyebrow="BANTUAN AKUN" title="Reset password" subtitle="Masukkan email terdaftar untuk menerima instruksi reset." onBack={() => router.back()} />
      <Panel style={styles.card}>
        <TextField label="Email terdaftar" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="nama@kampus.ac.id" />
        <AppButton title="Kirim instruksi reset" onPress={send} />
        <Text style={styles.note}>Pengiriman email memerlukan layanan backend.</Text>
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { gap: 15 },
  note: { color: colors.softMuted, fontSize: 10, lineHeight: 15 },
});
