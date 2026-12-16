import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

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
    const trimmedName = name.trim();
    const trimmedNim = nim.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();
    const trimmedDivision = division.trim();

    if (trimmedName.length < 2) {
      setError("Nama lengkap minimal 2 karakter.");
      return;
    }
    if (trimmedNim.length < 4) {
      setError("NIM minimal 4 karakter (contoh: 2210512048).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Format email tidak valid (contoh: nama@kampus.ac.id).");
      return;
    }
    if (trimmedPhone.length < 8) {
      setError("Nomor WhatsApp minimal 8 angka/karakter (contoh: 081234567890).");
      return;
    }
    if (trimmedDivision.length < 2) {
      setError("Divisi laboratorium minimal 2 karakter (contoh: TechOps).");
      return;
    }
    if (password.length < 8) {
      setError("Password minimal 8 karakter.");
      return;
    }
    if (password.length > 72) {
      setError("Password maksimal 72 karakter.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const result = await authApi.register({
        name: trimmedName,
        nim: trimmedNim,
        email: trimmedEmail,
        phone: trimmedPhone,
        division: trimmedDivision,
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
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : null}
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
  errorBox: {
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#F0DCD9",
    backgroundColor: colors.redSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  error: { color: colors.red, fontSize: 12, fontWeight: "600", lineHeight: 17 },
});
