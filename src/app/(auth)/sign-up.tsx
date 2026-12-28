import { Link } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useAuth } from "@/context/AuthContext";

const SIGN_UP_DIVISIONS = ["IT", "CS", "Teknisi", "Marketing", "Support", "Lainnya"];

export default function SignUpScreen() {
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState("");
  const [division, setDivision] = useState("");
  const [otherDivision, setOtherDivision] = useState("");
  const [divisionPickerVisible, setDivisionPickerVisible] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSignUp = async () => {
    const selectedDivision =
      division === "Lainnya" ? otherDivision.trim() : division.trim();
    if (!email.trim() || !password || !fullName.trim() || !selectedDivision) {
      setError("Nama lengkap, divisi, email, dan password wajib diisi.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setMessage(null);
    const result = await signUp(email, password, fullName, selectedDivision);
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
    } else {
      setMessage("Pendaftaran berhasil. Periksa email Anda jika verifikasi diperlukan.");
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Daftar Akun HRIS</Text>
        <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Nama lengkap" placeholderTextColor="#9CA3AF" editable={!submitting} />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: submitting, expanded: divisionPickerVisible }}
          style={styles.divisionPicker}
          onPress={() => setDivisionPickerVisible(true)}
          disabled={submitting}
        >
          <Text style={division ? styles.divisionSelected : styles.divisionPlaceholder}>
            {division || "Pilih divisi"}
          </Text>
          <Text style={styles.divisionPickerIndicator}>v</Text>
        </Pressable>
        {division === "Lainnya" ? (
          <TextInput
            style={styles.input}
            value={otherDivision}
            onChangeText={setOtherDivision}
            placeholder="Nama divisi"
            placeholderTextColor="#9CA3AF"
            editable={!submitting}
          />
        ) : null}
        <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor="#9CA3AF" autoCapitalize="none" keyboardType="email-address" editable={!submitting} />
        <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Password" placeholderTextColor="#9CA3AF" secureTextEntry editable={!submitting} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}
        <Modal
          animationType="fade"
          transparent
          visible={divisionPickerVisible}
          onRequestClose={() => setDivisionPickerVisible(false)}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setDivisionPickerVisible(false)}
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Pilih divisi</Text>
              {SIGN_UP_DIVISIONS.map((option) => (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  style={styles.divisionOption}
                  onPress={() => {
                    setDivision(option);
                    setDivisionPickerVisible(false);
                  }}
                >
                  <Text style={styles.divisionOptionText}>{option}</Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Modal>
        <Pressable
          style={({ pressed }) => [styles.button, (submitting || pressed) && styles.buttonDisabled]}
          onPress={handleSignUp}
          disabled={submitting}
        >
          {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Daftar</Text>}
        </Pressable>
        <Link href={"/sign-in" as never} style={styles.link}>Sudah punya akun? Masuk</Link>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", backgroundColor: "#F3F4F6", padding: 20 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 24 },
  title: { fontSize: 24, fontWeight: "700", color: "#1F2937", marginBottom: 20, textAlign: "center" },
  input: { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 10, paddingHorizontal: 14, height: 48, marginBottom: 12, color: "#111827" },
  divisionPicker: { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 10, paddingHorizontal: 14, height: 48, marginBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  divisionPlaceholder: { color: "#9CA3AF" },
  divisionSelected: { color: "#111827" },
  divisionPickerIndicator: { color: "#6B7280" },
  modalBackdrop: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "rgba(0, 0, 0, 0.4)" },
  modalCard: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: "700", color: "#1F2937", marginBottom: 8 },
  divisionOption: { minHeight: 44, justifyContent: "center", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  divisionOptionText: { color: "#111827" },
  error: { color: "#B91C1C", marginBottom: 12 },
  message: { color: "#047857", marginBottom: 12 },
  button: { height: 48, borderRadius: 10, backgroundColor: "#4F46E5", justifyContent: "center", alignItems: "center" },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: "#FFFFFF", fontWeight: "700" },
  link: { color: "#4F46E5", textAlign: "center", marginTop: 18, fontWeight: "600" },
});
