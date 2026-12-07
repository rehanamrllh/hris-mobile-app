import { useCallback, useEffect, useState } from "react";
import type * as Location from "expo-location";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { BiometricVerifyButton } from "@/components/BiometricVerifyButton";
import { LocationCard } from "@/components/LocationCard";
import { useAuth } from "@/context/AuthContext";
import {
  clockOut,
  getAttendanceRecords,
  submitCheckIn,
  type AttendanceRecord,
} from "@/services/attendanceService";
import type { BiometricType } from "@/hooks/useBiometricAuth";

export function AttendanceScreen() {
  const { user } = useAuth();
  const userId = user?.id;
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [authMethod, setAuthMethod] = useState<BiometricType | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!userId) {
      return;
    }

    let isMounted = true;
    const loadRecords = async () => {
      try {
        const nextRecords = await getAttendanceRecords(userId);
        if (isMounted) {
          setRecords(nextRecords);
        }
      } catch (error: unknown) {
        if (isMounted) {
          Alert.alert(
            "Gagal Memuat Presensi",
            error instanceof Error ? error.message : "Terjadi kesalahan.",
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadRecords();
    return () => {
      isMounted = false;
    };
  }, [userId]);

  const onLocationFetched = useCallback(
    (nextLocation: Location.LocationObject | null) => {
      setLocation(nextLocation);
    },
    [],
  );

  const onVerified = useCallback((method: BiometricType) => {
    setAuthMethod(method);
    setIsVerified(true);
  }, []);

  const onVerificationReset = useCallback(() => {
    setAuthMethod(null);
    setIsVerified(false);
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const activeRecord = records.find(
    (record) => record.work_date === today && record.check_out === null,
  );
  const canSubmitCheckIn =
    location !== null &&
    isVerified === true &&
    !isSubmitting &&
    !activeRecord;

  const handleSubmitCheckIn = async () => {
    if (!user?.id || !location || !isVerified || !authMethod) {
      return;
    }

    setIsSubmitting(true);
    try {
      const record = await submitCheckIn({
        userId: user.id,
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy,
        authMethod,
      });
      setRecords((current) => [
        record,
        ...current.filter((item) => item.id !== record.id),
      ]);
      setIsVerified(false);
      setAuthMethod(null);
      setLocation(null);
      Alert.alert("Check-In Berhasil", "Presensi Anda berhasil disimpan.");
    } catch (error: unknown) {
      Alert.alert(
        "Check-In Gagal",
        error instanceof Error ? error.message : "Terjadi kesalahan.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClockOut = async () => {
    if (!user?.id || !activeRecord) {
      return;
    }

    setIsSubmitting(true);
    try {
      const updatedRecord = await clockOut(user.id, activeRecord.id);
      setRecords((current) =>
        current.map((record) =>
          record.id === updatedRecord.id ? updatedRecord : record,
        ),
      );
      Alert.alert("Check-Out Berhasil", "Waktu pulang Anda berhasil disimpan.");
    } catch (error: unknown) {
      Alert.alert(
        "Check-Out Gagal",
        error instanceof Error ? error.message : "Terjadi kesalahan.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>
          Presensi Hari Ini
        </Text>
        <Text style={styles.secondaryText}>
          {new Date().toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </Text>
        <Text style={styles.bodyText}>
          {activeRecord
            ? `Sudah check-in pukul ${new Date(activeRecord.check_in).toLocaleTimeString(
                "id-ID",
                { hour: "2-digit", minute: "2-digit" },
              )}`
            : "Belum melakukan check-in"}
        </Text>
      </View>

      {!activeRecord && (
        <>
          <LocationCard onLocationFetched={onLocationFetched} />
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              Verifikasi Identitas
            </Text>
            <BiometricVerifyButton
              onVerified={onVerified}
              onVerificationReset={onVerificationReset}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSubmitCheckIn }}
              disabled={!canSubmitCheckIn}
              onPress={() => void handleSubmitCheckIn()}
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.buttonPressed,
                !canSubmitCheckIn && styles.buttonDisabled,
              ]}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.buttonText}>
                  Submit Check-In
                </Text>
              )}
            </Pressable>
            <Text style={styles.hint}>
              Tombol aktif setelah lokasi diperoleh dan biometrik berhasil
              diverifikasi.
            </Text>
          </View>
        </>
      )}

      {activeRecord && (
        <Pressable
          accessibilityRole="button"
          disabled={isSubmitting}
          onPress={() => void handleClockOut()}
          style={({ pressed }) => [
            styles.submitButton,
            styles.checkOutButton,
            pressed && styles.buttonPressed,
            isSubmitting && styles.buttonDisabled,
          ]}
        >
          <Text style={styles.buttonText}>Check-Out (Pulang)</Text>
        </Pressable>
      )}

      <Text style={styles.sectionTitle}>
        Riwayat Presensi
      </Text>
      {isLoading ? (
        <ActivityIndicator />
      ) : records.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.secondaryText}>
            Belum ada riwayat presensi.
          </Text>
        </View>
      ) : (
        records.map((record) => (
          <View key={record.id} style={styles.recordCard}>
            <View style={styles.recordHeader}>
              <Text style={styles.recordDate}>
                {new Date(`${record.work_date}T00:00:00`).toLocaleDateString(
                  "id-ID",
                  { day: "2-digit", month: "short", year: "numeric" },
                )}
              </Text>
              <Text style={styles.recordStatus}>
                {record.status}
              </Text>
            </View>
            <Text style={styles.bodyText}>
              Masuk:{" "}
              {new Date(record.check_in).toLocaleTimeString("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
              })}
              {"  •  "}
              Keluar:{" "}
              {record.check_out
                ? new Date(record.check_out).toLocaleTimeString("id-ID", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "Belum"}
            </Text>
            <Text style={styles.secondaryText}>
              {record.auth_method ?? "Metode verifikasi tidak tersedia"}
              {record.latitude !== null && record.longitude !== null
                ? ` · ${record.latitude.toFixed(5)}, ${record.longitude.toFixed(5)}`
                : ""}
              {record.accuracy !== null
                ? ` · ±${record.accuracy} m`
                : ""}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    gap: 16,
    paddingBottom: 36,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    elevation: 2,
  },
  title: {
    color: "#111827",
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
  },
  sectionTitle: {
    color: "#1F2937",
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "700",
  },
  bodyText: {
    color: "#374151",
    fontSize: 14,
  },
  secondaryText: {
    color: "#6B7280",
    fontSize: 13,
  },
  submitButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "#4F46E5",
    paddingHorizontal: 16,
  },
  checkOutButton: {
    backgroundColor: "#dc2626",
  },
  buttonPressed: {
    backgroundColor: "#4338CA",
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonText: {
    color: "#ffffff",
    fontWeight: "600",
  },
  hint: {
    fontSize: 13,
  },
  recordCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    elevation: 1,
  },
  recordHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  recordDate: {
    color: "#111827",
    fontWeight: "700",
  },
  recordStatus: {
    color: "#4F46E5",
    fontWeight: "600",
  },
});
