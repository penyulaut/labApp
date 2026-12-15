import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { ApiError } from "@/api/client";
import { authApi } from "@/api/endpoints";
import {
  AppButton,
  Page,
  Panel,
  ScreenHeading,
  TextField,
} from "@/components/labassist-ui";
import { colors } from "@/constants/labassist";
import { showAlert } from "@/utils/alert";

export default function RegisterScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [nim, setNim] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [division, setDivision] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    if (
      !name.trim() ||
      !nim.trim() ||
      !email.trim() ||
      !phone.trim() ||
      !division.trim()
    ) {
      setError("Lengkapi semua biodata sebelum mendaftar.");
      return;
    }
    if (password.length < 8) {
      setError("Password minimal 8 karakter.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const result = await authApi.register({
        name: name.trim(),
        nim: nim.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        division: division.trim(),
        password,
      });
      showAlert(
        "Pendaftaran diterima",
        result.message ||
          "Akun terdaftar dan menunggu persetujuan koordinator.",
        [{ text: "Kembali ke masuk", onPress: () => router.replace("/login") }],
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal mendaftarkan akun.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Page>
      <ScreenHeading
        eyebrow="REGISTRASI ASISTEN"
        title="Buat akun asisten"
        subtitle="Akun akan menunggu verifikasi Koordinator Lab."
        onBack={() => router.back()}
      />
      <Panel style={styles.card}>
        <TextField
          label="Nama lengkap"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setError("");
          }}
          autoCapitalize="words"
          placeholder="Nama sesuai identitas"
        />
        <TextField
          label="NIM"
          value={nim}
          onChangeText={(value) => {
            setNim(value);
            setError("");
          }}
          keyboardType="number-pad"
          placeholder="Contoh: 2210512048"
        />
        <TextField
          label="Email kampus"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            setError("");
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="nama@kampus.ac.id"
        />
        <TextField
          label="Nomor WhatsApp"
          value={phone}
          onChangeText={(value) => {
            setPhone(value);
            setError("");
          }}
          keyboardType="phone-pad"
          placeholder="+62 812..."
        />
        <TextField
          label="Divisi laboratorium"
          value={division}
          onChangeText={(value) => {
            setDivision(value);
            setError("");
          }}
          autoCapitalize="words"
          placeholder="Contoh: TechOps, MedOps, Public Relations"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            setError("");
          }}
          secureTextEntry
          placeholder="Minimal 8 karakter"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton
          title={submitting ? "Mendaftar..." : "Daftar akun"}
          disabled={submitting}
          onPress={handleRegister}
        />
      </Panel>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  error: { color: colors.red, fontSize: 12, lineHeight: 17 },
});
