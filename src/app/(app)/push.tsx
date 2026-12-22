import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { registerForPushNotificationsAsync } from "@/lib/notificationService";

export default function PushNotificationScreen() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);

  const registerToken = async () => {
    setIsRegistering(true);
    setError(null);

    try {
      setToken(await registerForPushNotificationsAsync());
    } catch (registrationError: unknown) {
      const reason =
        registrationError instanceof Error
          ? registrationError.message
          : String(registrationError);
      setError(reason);
    } finally {
      setIsRegistering(false);
    }
  };

  const openExpoPushTool = async () => {
    try {
      await Linking.openURL("https://expo.dev/notifications");
    } catch (openError: unknown) {
      const reason =
        openError instanceof Error ? openError.message : String(openError);
      setError(`Gagal membuka Expo Push Tool: ${reason}`);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Uji Remote Push</Text>
        <Text style={styles.intro}>
          Daftarkan perangkat fisik untuk mendapatkan Expo push token, lalu
          gunakan token tersebut di Expo Push Tool.
        </Text>

        <Pressable
          accessibilityRole="button"
          disabled={isRegistering}
          onPress={() => void registerToken()}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && styles.buttonPressed,
            isRegistering && styles.buttonDisabled,
          ]}
        >
          {isRegistering ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryButtonText}>Daftarkan Expo Push Token</Text>
          )}
        </Pressable>

        {error ? (
          <View accessibilityRole="alert" style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {token ? (
          <View style={styles.tokenCard}>
            <Text style={styles.sectionTitle}>Expo push token</Text>
            <Text selectable style={styles.token}>
              {token}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F3F4F6" },
  content: { padding: 20, gap: 16 },
  title: { color: "#111827", fontSize: 24, fontWeight: "700" },
  intro: { color: "#4B5563", fontSize: 14, lineHeight: 21 },
  primaryButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "#4F46E5",
    paddingHorizontal: 16,
  },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "700" },
  buttonPressed: { opacity: 0.8 },
  buttonDisabled: { opacity: 0.6 },
  errorBox: {
    borderRadius: 8,
    backgroundColor: "#FEE2E2",
    padding: 12,
  },
  errorText: { color: "#991B1B", lineHeight: 20 },
  tokenCard: {
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 16,
    gap: 10,
  },
  sectionTitle: { color: "#1F2937", fontSize: 16, fontWeight: "700" },
  token: { color: "#3730A3", fontSize: 13, lineHeight: 20 },
  note: { color: "#6B7280", fontSize: 12, lineHeight: 18 },
  instructionsCard: {
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 16,
    gap: 12,
  },
  instruction: { color: "#4B5563", fontSize: 13, lineHeight: 20 },
  secondaryButton: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 16,
  },
  secondaryButtonText: { color: "#3730A3", fontWeight: "700" },
});
