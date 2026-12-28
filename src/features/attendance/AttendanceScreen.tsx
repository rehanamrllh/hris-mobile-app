import { useCallback, useEffect, useState } from "react";
import type * as Location from "expo-location";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { BiometricVerifyButton } from "@/components/BiometricVerifyButton";
import { LocationCard } from "@/components/LocationCard";
import { useAuth } from "@/context/AuthContext";
import { getJakartaDateIso } from "@/lib/dateUtils";
import {
  cancelScheduledNotification,
  getScheduledAttendanceReminders,
  scheduleDailyNotification,
  type ScheduledAttendanceReminder,
} from "@/lib/localNotificationService";
import {
  isNetworkError,
  readCache,
  writeCache,
} from "@/lib/offlineStorage";
import {
  clockOut,
  getAttendanceRecordsPage,
  submitCheckIn,
  type AttendanceCursor,
  type AttendanceRecord,
} from "@/services/attendanceService";
import type { BiometricType } from "@/hooks/useBiometricAuth";

type AttendanceReminderType = ScheduledAttendanceReminder["type"];

function parseReminderTime(value: string): { hour: number; minute: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) {
    return null;
  }

  return {
    hour: Number(match[1]),
    minute: Number(match[2]),
  };
}

function getAttendanceCacheKey(userId: string): string {
  return `attendance:${userId}`;
}

export function AttendanceScreen() {
  const { user } = useAuth();
  const userId = user?.id;
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [authMethod, setAuthMethod] = useState<BiometricType | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [nextCursor, setNextCursor] = useState<AttendanceCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkInReminderTime, setCheckInReminderTime] = useState("08:00");
  const [checkOutReminderTime, setCheckOutReminderTime] = useState("17:00");
  const [attendanceReminders, setAttendanceReminders] = useState<
    ScheduledAttendanceReminder[]
  >([]);
  const [selectedReminderId, setSelectedReminderId] = useState<string | null>(
    null,
  );
  const [isManagingReminder, setIsManagingReminder] = useState(false);
  const [isLoadingReminders, setIsLoadingReminders] = useState(
    Platform.OS !== "web",
  );

  const loadFirstPage = useCallback(
    async (refresh = false) => {
      if (!userId) return;

      if (refresh) {
        setIsRefreshing(true);
      }

      try {
        const page = await getAttendanceRecordsPage(userId, null);
        setRecords(page.items);
        setNextCursor(page.nextCursor);
        setHasMore(page.hasMore);
        setIsOffline(false);
        await writeCache(getAttendanceCacheKey(userId), page.items);
      } catch (error: unknown) {
        if (isNetworkError(error)) {
          setIsOffline(true);
          const cached = await readCache<AttendanceRecord[]>(
            getAttendanceCacheKey(userId),
          );
          if (cached) {
            setRecords(cached);
          }
        } else {
          Alert.alert(
            "Gagal Memuat Presensi",
            error instanceof Error ? error.message : "Terjadi kesalahan.",
          );
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [userId],
  );

  const loadMoreRecords = useCallback(async () => {
    if (!userId || !hasMore || !nextCursor || isLoadingMore || isLoading || isRefreshing) {
      return;
    }

    setIsLoadingMore(true);
    try {
      const page = await getAttendanceRecordsPage(userId, nextCursor);
      setRecords((current) => {
        const seen = new Set(current.map((item) => item.id));
        const merged = [
          ...current,
          ...page.items.filter((item) => !seen.has(item.id)),
        ];
        void writeCache(getAttendanceCacheKey(userId), merged);
        return merged;
      });
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
      setIsOffline(false);
    } catch (error: unknown) {
      if (isNetworkError(error)) {
        setIsOffline(true);
      }
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMore, isLoading, isLoadingMore, isRefreshing, nextCursor, userId]);

  useEffect(() => {
    if (!userId) {
      return;
    }

    let isMounted = true;
    const bootstrap = async () => {
      const cached = await readCache<AttendanceRecord[]>(
        getAttendanceCacheKey(userId),
      );
      if (isMounted && cached && cached.length > 0) {
        setRecords(cached);
        setIsLoading(false);
      }
      if (isMounted) {
        await loadFirstPage(false);
      }
    };

    void bootstrap();
    return () => {
      isMounted = false;
    };
  }, [loadFirstPage, userId]);

  useEffect(() => {
    let isMounted = true;

    if (Platform.OS === "web") {
      return () => {
        isMounted = false;
      };
    }

    void getScheduledAttendanceReminders()
      .then((reminders) => {
        if (isMounted) {
          setAttendanceReminders(reminders);
          const checkInReminder = reminders.find(
            (reminder) => reminder.type === "check-in",
          );
          const checkOutReminder = reminders.find(
            (reminder) => reminder.type === "check-out",
          );
          if (checkInReminder) {
            setCheckInReminderTime(checkInReminder.time);
          }
          if (checkOutReminder) {
            setCheckOutReminderTime(checkOutReminder.time);
          }
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          Alert.alert(
            "Gagal Memuat Pengingat",
            error instanceof Error ? error.message : "Terjadi kesalahan.",
          );
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingReminders(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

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

  const today = getJakartaDateIso();
  const activeRecord = records.find(
    (record) => record.work_date === today && record.check_out === null,
  );
  const canSubmitCheckIn =
    location !== null &&
    isVerified === true &&
    !isSubmitting &&
    !activeRecord;
  const hasCheckInReminder = attendanceReminders.some(
    (reminder) => reminder.type === "check-in",
  );
  const hasCheckOutReminder = attendanceReminders.some(
    (reminder) => reminder.type === "check-out",
  );

  const handleSubmitCheckIn = async () => {
    if (!userId || !location || !isVerified || !authMethod) {
      return;
    }

    setIsSubmitting(true);
    try {
      const record = await submitCheckIn({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy,
        authMethod,
      });
      setRecords((current) => {
        const next = [record, ...current.filter((item) => item.id !== record.id)];
        void writeCache(getAttendanceCacheKey(userId), next);
        return next;
      });
      setIsOffline(false);
      setIsVerified(false);
      setAuthMethod(null);
      setLocation(null);
      Alert.alert("Check-In Berhasil", "Presensi Anda berhasil disimpan.");
    } catch (error: unknown) {
      if (isNetworkError(error)) {
        setIsOffline(true);
        Alert.alert(
          "Koneksi Terputus",
          "Check-in memerlukan koneksi ke server agar waktu presensi dapat diverifikasi. Silakan coba lagi saat terhubung.",
        );
      } else {
        Alert.alert(
          "Check-In Gagal",
          error instanceof Error ? error.message : "Terjadi kesalahan.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClockOut = async () => {
    if (!userId || !activeRecord) {
      return;
    }

    setIsSubmitting(true);
    try {
      const updatedRecord = await clockOut(activeRecord.id);
      setRecords((current) => {
        const next = current.map((record) =>
          record.id === updatedRecord.id ? updatedRecord : record,
        );
        void writeCache(getAttendanceCacheKey(userId), next);
        return next;
      });
      setIsOffline(false);
      Alert.alert("Check-Out Berhasil", "Waktu pulang Anda berhasil disimpan.");
    } catch (error: unknown) {
      if (isNetworkError(error)) {
        setIsOffline(true);
        Alert.alert(
          "Koneksi Terputus",
          "Check-out memerlukan koneksi ke server agar waktu pulang dapat diverifikasi. Silakan coba lagi saat terhubung.",
        );
      } else {
        Alert.alert(
          "Check-Out Gagal",
          error instanceof Error ? error.message : "Terjadi kesalahan.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const scheduleAttendanceReminder = async (
    type: AttendanceReminderType,
  ): Promise<void> => {
    const time =
      type === "check-in" ? checkInReminderTime : checkOutReminderTime;
    const parsedTime = parseReminderTime(time);

    if (!parsedTime) {
      Alert.alert("Waktu tidak valid", "Masukkan waktu dengan format HH:MM.");
      return;
    }

    if (type === "check-in" ? hasCheckInReminder : hasCheckOutReminder) {
      Alert.alert(
        "Pengingat sudah aktif",
        "Batalkan pengingat yang ada sebelum mengatur waktu baru.",
      );
      return;
    }

    const isCheckIn = type === "check-in";
    setIsManagingReminder(true);
    try {
      const id = await scheduleDailyNotification(
        {
          title: isCheckIn
            ? "Pengingat Check-In"
            : "Pengingat Check-Out",
          body: isCheckIn
            ? "Jangan lupa mencatat waktu masuk pada absensi hari ini."
            : "Jangan lupa mencatat waktu pulang pada absensi hari ini.",
          data: {
            attendanceReminderType: type,
            attendanceReminderTime: time,
          },
        },
        parsedTime.hour,
        parsedTime.minute,
      );
      setAttendanceReminders((current) => [
        ...current,
        { id, type, time },
      ]);
      setSelectedReminderId(id);
      Alert.alert(
        "Pengingat dijadwalkan",
        `${isCheckIn ? "Check-in" : "Check-out"} setiap hari pukul ${time}.`,
      );
    } catch (error: unknown) {
      Alert.alert(
        "Gagal menjadwalkan pengingat",
        error instanceof Error ? error.message : "Terjadi kesalahan.",
      );
    } finally {
      setIsManagingReminder(false);
    }
  };

  const cancelSelectedReminder = async (): Promise<void> => {
    if (!selectedReminderId) {
      return;
    }

    setIsManagingReminder(true);
    try {
      await cancelScheduledNotification(selectedReminderId);
      setAttendanceReminders((current) =>
        current.filter((reminder) => reminder.id !== selectedReminderId),
      );
      setSelectedReminderId(null);
      Alert.alert("Pengingat dibatalkan", "Pengingat terpilih telah dibatalkan.");
    } catch (error: unknown) {
      Alert.alert(
        "Gagal membatalkan pengingat",
        error instanceof Error ? error.message : "Terjadi kesalahan.",
      );
    } finally {
      setIsManagingReminder(false);
    }
  };

  const renderRecordItem = ({ item: record }: { item: AttendanceRecord }) => (
    <View style={styles.recordCard}>
      <View style={styles.recordHeader}>
        <Text style={styles.recordDate}>
          {new Date(`${record.work_date}T00:00:00`).toLocaleDateString(
            "id-ID",
            { day: "2-digit", month: "short", year: "numeric" },
          )}
        </Text>
        <Text style={styles.recordStatus}>{record.status}</Text>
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
        {record.accuracy !== null ? ` · ±${record.accuracy} m` : ""}
      </Text>
    </View>
  );

  const listHeader = (
    <View style={styles.headerSections}>
      {isOffline ? (
        <View accessibilityRole="alert" style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>
            Sedang offline — menampilkan riwayat presensi dari cache lokal.
          </Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.title}>Presensi Hari Ini</Text>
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
            <Text style={styles.sectionTitle}>Verifikasi Identitas</Text>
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
                <Text style={styles.buttonText}>Submit Check-In</Text>
              )}
            </Pressable>
            <Text style={styles.hint}>
              Tombol aktif setelah lokasi diperoleh dan biometrik berhasil
              diverifikasi. Waktu dicatat oleh server (Asia/Jakarta).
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

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Pengingat Absensi</Text>
        <Text style={styles.secondaryText}>
          Atur pengingat harian untuk mencatat waktu masuk dan pulang.
        </Text>
        {isLoadingReminders ? <ActivityIndicator size="small" /> : null}

        <View style={styles.reminderControl}>
          <Text style={styles.reminderLabel}>Waktu check-in (HH:MM)</Text>
          <TextInput
            accessibilityLabel="Waktu pengingat check-in"
            editable={
              !isManagingReminder &&
              !isLoadingReminders &&
              !hasCheckInReminder
            }
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            onChangeText={setCheckInReminderTime}
            placeholder="08:00"
            style={styles.reminderTimeInput}
            value={checkInReminderTime}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              disabled:
                isManagingReminder ||
                isLoadingReminders ||
                hasCheckInReminder,
            }}
            disabled={
              isManagingReminder || isLoadingReminders || hasCheckInReminder
            }
            onPress={() => void scheduleAttendanceReminder("check-in")}
            style={({ pressed }) => [
              styles.submitButton,
              pressed && styles.buttonPressed,
              (isManagingReminder || isLoadingReminders) &&
                styles.buttonDisabled,
              hasCheckInReminder && styles.buttonDisabled,
            ]}
          >
            <Text style={styles.buttonText}>Jadwalkan Check-In</Text>
          </Pressable>
        </View>

        <View style={styles.reminderControl}>
          <Text style={styles.reminderLabel}>Waktu check-out (HH:MM)</Text>
          <TextInput
            accessibilityLabel="Waktu pengingat check-out"
            editable={
              !isManagingReminder &&
              !isLoadingReminders &&
              !hasCheckOutReminder
            }
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            onChangeText={setCheckOutReminderTime}
            placeholder="17:00"
            style={styles.reminderTimeInput}
            value={checkOutReminderTime}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              disabled:
                isManagingReminder ||
                isLoadingReminders ||
                hasCheckOutReminder,
            }}
            disabled={
              isManagingReminder || isLoadingReminders || hasCheckOutReminder
            }
            onPress={() => void scheduleAttendanceReminder("check-out")}
            style={({ pressed }) => [
              styles.submitButton,
              pressed && styles.buttonPressed,
              (isManagingReminder || isLoadingReminders) &&
                styles.buttonDisabled,
              hasCheckOutReminder && styles.buttonDisabled,
            ]}
          >
            <Text style={styles.buttonText}>Jadwalkan Check-Out</Text>
          </Pressable>
        </View>

        {attendanceReminders.length > 0 ? (
          <View style={styles.reminderList}>
            <Text style={styles.reminderLabel}>Pengingat aktif</Text>
            {attendanceReminders.map((reminder) => {
              const isSelected = reminder.id === selectedReminderId;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  key={reminder.id}
                  onPress={() => setSelectedReminderId(reminder.id)}
                  style={[
                    styles.reminderItem,
                    isSelected && styles.reminderItemSelected,
                  ]}
                >
                  <Text style={styles.reminderItemTitle}>
                    {reminder.type === "check-in" ? "Check-in" : "Check-out"} ·{" "}
                    {reminder.time}
                  </Text>
                  <Text selectable style={styles.reminderId}>
                    ID: {reminder.id}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                disabled:
                  isManagingReminder ||
                  isLoadingReminders ||
                  !selectedReminderId,
              }}
              disabled={
                isManagingReminder || isLoadingReminders || !selectedReminderId
              }
              onPress={() => void cancelSelectedReminder()}
              style={({ pressed }) => [
                styles.cancelReminderButton,
                pressed && styles.cancelReminderButtonPressed,
                (isManagingReminder ||
                  isLoadingReminders ||
                  !selectedReminderId) &&
                  styles.buttonDisabled,
              ]}
            >
              <Text style={styles.cancelReminderButtonText}>
                Batalkan pengingat terpilih
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <Text style={styles.sectionTitle}>Riwayat Presensi</Text>
    </View>
  );

  return (
    <FlatList
      data={records}
      keyExtractor={(item) => item.id}
      renderItem={renderRecordItem}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={
        isLoading ? (
          <ActivityIndicator style={styles.loader} />
        ) : (
          <View style={styles.card}>
            <Text style={styles.secondaryText}>
              Belum ada riwayat presensi.
            </Text>
          </View>
        )
      }
      ListFooterComponent={
        isLoadingMore ? <ActivityIndicator style={styles.footerLoader} /> : undefined
      }
      onEndReached={() => void loadMoreRecords()}
      onEndReachedThreshold={0.4}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void loadFirstPage(true)}
          tintColor="#4F46E5"
        />
      }
      contentContainerStyle={styles.content}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 36,
  },
  headerSections: {
    gap: 16,
    marginBottom: 16,
  },
  separator: {
    height: 12,
  },
  loader: {
    marginVertical: 20,
  },
  footerLoader: {
    marginVertical: 16,
  },
  offlineBanner: {
    backgroundColor: "#FEF3C7",
    borderColor: "#F59E0B",
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  offlineBannerText: {
    color: "#92400E",
    fontSize: 13,
    fontWeight: "600",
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
    color: "#4B5563",
  },
  reminderControl: {
    gap: 8,
  },
  reminderLabel: {
    color: "#374151",
    fontSize: 14,
    fontWeight: "600",
  },
  reminderTimeInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    color: "#111827",
    paddingHorizontal: 12,
  },
  reminderList: {
    gap: 8,
    marginTop: 4,
  },
  reminderItem: {
    gap: 4,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    padding: 12,
  },
  reminderItemSelected: {
    borderColor: "#4F46E5",
    backgroundColor: "#EEF2FF",
  },
  reminderItemTitle: {
    color: "#1F2937",
    fontWeight: "600",
  },
  reminderId: {
    color: "#6B7280",
    fontSize: 12,
  },
  cancelReminderButton: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 16,
  },
  cancelReminderButtonPressed: {
    backgroundColor: "#FECACA",
  },
  cancelReminderButtonText: {
    color: "#991B1B",
    fontWeight: "600",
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
