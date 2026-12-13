import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import { AppButton, ChoiceChips, Page, Panel, ScreenHeading, TextField } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';

export default function RegisterScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [nim, setNim] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [division, setDivision] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const register = () => {
    if (!name.trim() || !nim.trim() || !email.trim() || !phone.trim() || !division) {
      setError('Lengkapi semua biodata sebelum mendaftar.');
      return;
    }
    if (password.length < 8) {
      setError('Password minimal 8 karakter.');
      return;
    }
    Alert.alert(
      'Pendaftaran diterima',
      'Akun demo berstatus menunggu verifikasi. Pendaftaran belum disimpan ke server.',
      [{ text: 'Kembali ke masuk', onPress: () => router.replace('/login') }],
    );
  };

  return (
    <Page>
      <ScreenHeading eyebrow="REGISTRASI ASISTEN" title="Buat akun asisten" subtitle="Akun akan menunggu verifikasi Koordinator Lab." onBack={() => router.back()} />
      <Panel style={styles.card}>
        <TextField label="Nama lengkap" value={name} onChangeText={setName} autoCapitalize="words" placeholder="Nama sesuai identitas" />
        <TextField label="NIM" value={nim} onChangeText={setNim} keyboardType="number-pad" placeholder="Contoh: 2210512048" />
        <TextField label="Email kampus" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="nama@kampus.ac.id" />
        <TextField label="Nomor WhatsApp" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+62 812..." />
        <ChoiceChips label="Divisi laboratorium" options={['Jaringan', 'Pemrograman', 'Multimedia']} selected={division} onSelect={setDivision} />
        <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Minimal 8 karakter" />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton title="Daftar akun" onPress={register} />
        <Text style={styles.note}>Data pendaftaran tidak dikirim atau disimpan ke server.</Text>
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  error: { color: colors.red, fontSize: 12 },
  note: { color: colors.softMuted, fontSize: 10, textAlign: 'center' },
});
