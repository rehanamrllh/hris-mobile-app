import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  createLeaveRequest,
  deleteLeaveRequest,
  flushQueuedLeaveRequests,
  getAllLeaveRequestsPage,
  getMyLeaveRequestsPage,
  updateLeaveRequest,
  updatePendingLeaveRequest,
  type LeaveCursor,
  type LeaveRequest,
  type LeaveRequestInput,
} from "@/services/leaveRequestApi";
import { approveLeaveRequestAndNotify } from "@/services/leaveApprovalNotificationApi";
import { DatePickerField } from "@/components/DatePickerField";
import { useAuth } from "@/context/AuthContext";
import {
  canAccessEmployeeDirectory,
  canEditAllPendingLeaveRequests,
  getTrustedAccessRole,
} from "@/lib/authorization";
import {
  enqueueLeaveRequest,
  generateClientUuid,
  getQueuedLeaveRequests,
  isNetworkError,
  readCache,
  writeCache,
  type QueuedLeaveRequest,
} from "@/lib/offlineStorage";

const EMPTY_FORM = {
  type: "",
  start_date: "",
  end_date: "",
  reason: "",
};

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function getLeaveCacheKey(userId: string, canViewAll: boolean): string {
  return `leave:${canViewAll ? "all" : "mine"}:${userId}`;
}

export function LeaveContent() {
  const { user } = useAuth();
  const userId = user?.id;
  const canApproveRequests = canAccessEmployeeDirectory(
    getTrustedAccessRole(user?.app_metadata),
  );
  const canEditAllRequests = canEditAllPendingLeaveRequests(user?.app_metadata);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [queuedRequests, setQueuedRequests] = useState<QueuedLeaveRequest[]>([]);
  const [nextCursor, setNextCursor] = useState<LeaveCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [editingRequest, setEditingRequest] = useState<LeaveRequest | null>(null);
  const [requestToAccept, setRequestToAccept] = useState<LeaveRequest | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadRequests = useCallback(
    async (refresh = false) => {
      if (refresh) {
        setIsRefreshing(true);
      }

      try {
        if (userId) {
          const flushResult = await flushQueuedLeaveRequests(userId);
          setQueuedRequests(flushResult.remaining);
          if (flushResult.sentCount > 0) {
            setSuccessMessage(
              `${flushResult.sentCount} pengajuan cuti dari antrean offline berhasil dikirim.`,
            );
          }
        }

        const page = canEditAllRequests
          ? await getAllLeaveRequestsPage(null)
          : await getMyLeaveRequestsPage(null);

        setRequests(page.items);
        setNextCursor(page.nextCursor);
        setHasMore(page.hasMore);
        setIsOffline(false);
        setErrorMessage(null);
        if (userId) {
          await writeCache(
            getLeaveCacheKey(userId, canEditAllRequests),
            page.items,
          );
        }
      } catch (error: unknown) {
        if (isNetworkError(error)) {
          setIsOffline(true);
          if (userId) {
            const cached = await readCache<LeaveRequest[]>(
              getLeaveCacheKey(userId, canEditAllRequests),
            );
            if (cached) {
              setRequests(cached);
            }
          }
        } else {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Terjadi kesalahan saat memuat pengajuan cuti.",
          );
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [canEditAllRequests, userId],
  );

  const loadMoreRequests = useCallback(async () => {
    if (!hasMore || !nextCursor || isLoadingMore || isLoading || isRefreshing) {
      return;
    }

    setIsLoadingMore(true);
    try {
      const page = canEditAllRequests
        ? await getAllLeaveRequestsPage(nextCursor)
        : await getMyLeaveRequestsPage(nextCursor);

      setRequests((current) => {
        const seen = new Set(current.map((item) => item.id));
        const merged = [
          ...current,
          ...page.items.filter((item) => !seen.has(item.id)),
        ];
        if (userId) {
          void writeCache(
            getLeaveCacheKey(userId, canEditAllRequests),
            merged,
          );
        }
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
  }, [canEditAllRequests, hasMore, isLoading, isLoadingMore, isRefreshing, nextCursor, userId]);

  useEffect(() => {
    let isMounted = true;

    const bootstrap = async () => {
      if (userId) {
        const [cached, queued] = await Promise.all([
          readCache<LeaveRequest[]>(getLeaveCacheKey(userId, canEditAllRequests)),
          getQueuedLeaveRequests(userId),
        ]);
        if (isMounted) {
          setQueuedRequests(queued);
          if (cached && cached.length > 0) {
            setRequests(cached);
            setIsLoading(false);
          }
        }
      }

      if (isMounted) {
        await loadRequests(false);
      }
    };

    void bootstrap();
    return () => {
      isMounted = false;
    };
  }, [canEditAllRequests, loadRequests, userId]);

  const openCreateForm = () => {
    setEditingRequest(null);
    setForm({ ...EMPTY_FORM, type: "Cuti Tahunan" });
    setFormVisible(true);
  };

  const openEditForm = (request: LeaveRequest) => {
    setEditingRequest(request);
    setForm({
      type: request.type,
      start_date: request.start_date,
      end_date: request.end_date,
      reason: request.reason,
    });
    setFormVisible(true);
  };

  const handleSave = async () => {
    const input: LeaveRequestInput = {
      type: form.type.trim(),
      start_date: form.start_date.trim(),
      end_date: form.end_date.trim(),
      reason: form.reason.trim(),
    };

    if (!input.type || !input.reason) {
      Alert.alert("Data belum lengkap", "Jenis cuti dan alasan wajib diisi.");
      return;
    }
    if (!isValidDate(input.start_date) || !isValidDate(input.end_date)) {
      Alert.alert(
        "Tanggal tidak valid",
        "Silakan pilih tanggal mulai dan tanggal selesai yang valid.",
      );
      return;
    }
    if (input.end_date < input.start_date) {
      Alert.alert("Rentang tanggal tidak valid", "Tanggal selesai harus sama atau setelah tanggal mulai.");
      return;
    }

    setIsSaving(true);
    try {
      if (editingRequest) {
        if (canEditAllRequests) {
          await updatePendingLeaveRequest(editingRequest.id, input);
        } else {
          await updateLeaveRequest(editingRequest.id, input);
        }
      } else {
        const clientId = generateClientUuid();
        try {
          await createLeaveRequest(input, clientId);
        } catch (createError: unknown) {
          if (userId && isNetworkError(createError)) {
            const nextQueue = await enqueueLeaveRequest({
              id: clientId,
              userId,
              ...input,
              createdAt: new Date().toISOString(),
            });
            setQueuedRequests(nextQueue);
            setIsOffline(true);
            setFormVisible(false);
            setEditingRequest(null);
            setForm(EMPTY_FORM);
            setSuccessMessage(
              "Pengajuan cuti disimpan ke antrean offline dan akan dikirim ulang otomatis saat terhubung.",
            );
            return;
          }
          throw createError;
        }
      }

      setFormVisible(false);
      setEditingRequest(null);
      setForm(EMPTY_FORM);
      await loadRequests(true);
    } catch (error: unknown) {
      Alert.alert(
        "Gagal menyimpan",
        error instanceof Error ? error.message : "Terjadi kesalahan yang tidak diketahui.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (request: LeaveRequest) => {
    Alert.alert(
      "Hapus pengajuan?",
      `Pengajuan "${request.type}" akan dihapus permanen.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setIsSaving(true);
              try {
                await deleteLeaveRequest(request.id);
                await loadRequests(true);
              } catch (error: unknown) {
                Alert.alert(
                  "Gagal menghapus",
                  error instanceof Error
                    ? error.message
                    : "Terjadi kesalahan yang tidak diketahui.",
                );
              } finally {
                setIsSaving(false);
              }
            })();
          },
        },
      ],
    );
  };

  const handleAccept = (request: LeaveRequest) => {
    setActionErrorMessage(null);
    setSuccessMessage(null);
    setRequestToAccept(request);
  };

  const confirmAccept = async () => {
    if (!requestToAccept) return;

    setIsSaving(true);
    setActionErrorMessage(null);
    setSuccessMessage(null);

    try {
      const result = await approveLeaveRequestAndNotify(requestToAccept.id);
      setRequestToAccept(null);
      setSuccessMessage("Pengajuan cuti berhasil diterima.");
      if (result.message && !result.skipped) {
        setActionErrorMessage(result.message);
      } else if (!result.notificationSent && !result.skipped) {
        setActionErrorMessage(
          "Cuti disetujui, tetapi push notification gagal dikirim.",
        );
      }
      await loadRequests(true);
    } catch (error: unknown) {
      setActionErrorMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat menerima pengajuan cuti.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const renderRequestItem = ({ item: request }: { item: LeaveRequest }) => (
    <View style={styles.requestCard}>
      <View style={styles.requestHeading}>
        <Text style={styles.requestType}>{request.type}</Text>
        <View
          style={[
            styles.statusBadge,
            request.status === "Pending"
              ? styles.pendingBadge
              : styles.processedBadge,
          ]}
        >
          <Text
            style={[
              styles.statusText,
              request.status === "Pending"
                ? styles.pendingText
                : styles.processedText,
            ]}
          >
            {request.status === "Accepted" ? "Diterima" : request.status}
          </Text>
        </View>
      </View>
      {canEditAllRequests ? (
        <Text style={styles.applicant}>Pemohon: {request.user_id}</Text>
      ) : null}
      <Text style={styles.dates}>
        {request.start_date} s/d {request.end_date}
      </Text>
      <Text style={styles.reason}>{request.reason}</Text>
      {request.status === "Pending" &&
      (canEditAllRequests || request.user_id === user?.id) ? (
        <View style={styles.requestActions}>
          {canApproveRequests ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => handleAccept(request)}
              disabled={isSaving}
              style={({ pressed }) => [
                styles.acceptButton,
                pressed && styles.acceptButtonPressed,
                isSaving && styles.buttonDisabled,
              ]}
            >
              <Text style={styles.acceptButtonText}>Terima</Text>
            </Pressable>
          ) : null}
          {canEditAllRequests || request.user_id === user?.id ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => openEditForm(request)}
              disabled={isSaving}
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.secondaryButtonPressed,
                isSaving && styles.buttonDisabled,
              ]}
            >
              <Text style={styles.secondaryButtonText}>Edit</Text>
            </Pressable>
          ) : null}
          {request.user_id === user?.id ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => handleDelete(request)}
              disabled={isSaving}
              style={({ pressed }) => [
                styles.deleteButton,
                pressed && styles.deleteButtonPressed,
                isSaving && styles.buttonDisabled,
              ]}
            >
              <Text style={styles.deleteButtonText}>Hapus</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const listHeader = (
    <View style={styles.listHeader}>
      {isOffline ? (
        <View accessibilityRole="alert" style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>
            Sedang offline — menampilkan data dari cache lokal.
          </Text>
        </View>
      ) : null}

      {queuedRequests.length > 0 ? (
        <View style={styles.queueSection}>
          <View style={styles.queueHeaderRow}>
            <Text style={styles.queueTitle}>
              Antrean Offline ({queuedRequests.length})
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadRequests(true)}
              style={styles.retryQueueButton}
            >
              <Text style={styles.retryQueueText}>Kirim ulang</Text>
            </Pressable>
          </View>
          {queuedRequests.map((item) => (
            <View key={item.id} style={styles.queuedCard}>
              <View style={styles.requestHeading}>
                <Text style={styles.requestType}>{item.type}</Text>
                <View style={styles.queuedBadge}>
                  <Text style={styles.queuedBadgeText}>Menunggu kirim</Text>
                </View>
              </View>
              <Text style={styles.dates}>
                {item.start_date} s/d {item.end_date}
              </Text>
              <Text style={styles.reason}>{item.reason}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      <View style={styles.content}>
        <View style={styles.actionsRow}>
          <Text style={styles.sectionTitle}>
            {canEditAllRequests ? "Semua Pengajuan" : "Pengajuan Saya"}
          </Text>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.buttonPressed,
              isSaving && styles.buttonDisabled,
            ]}
            onPress={openCreateForm}
            disabled={isSaving}
          >
            <Text style={styles.primaryButtonText}>+ Ajukan Cuti</Text>
          </Pressable>
        </View>

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => pressed && styles.textButtonPressed}
              onPress={() => {
                setIsLoading(true);
                void loadRequests();
              }}
            >
              <Text style={styles.retryText}>Coba lagi</Text>
            </Pressable>
          </View>
        ) : null}
        {actionErrorMessage ? (
          <View accessibilityRole="alert" style={styles.errorBox}>
            <Text style={styles.errorText}>{actionErrorMessage}</Text>
          </View>
        ) : null}
        {successMessage ? (
          <View accessibilityRole="alert" style={styles.successBox}>
            <Text style={styles.successText}>{successMessage}</Text>
          </View>
        ) : null}

        {isLoading ? (
          <ActivityIndicator style={styles.loader} size="large" color="#4F46E5" />
        ) : (
          <FlatList
            data={requests}
            keyExtractor={(item) => item.id}
            renderItem={renderRequestItem}
            ListHeaderComponent={listHeader}
            ListEmptyComponent={
              !errorMessage && queuedRequests.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Belum ada pengajuan cuti</Text>
                  <Text style={styles.emptySubtitle}>
                    Tarik layar ke bawah untuk memperbarui daftar.
                  </Text>
                </View>
              ) : undefined
            }
            ListFooterComponent={
              isLoadingMore ? (
                <ActivityIndicator style={styles.footerLoader} color="#4F46E5" />
              ) : undefined
            }
            onEndReached={() => void loadMoreRequests()}
            onEndReachedThreshold={0.4}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => void loadRequests(true)}
                tintColor="#4F46E5"
              />
            }
          />
        )}
      </View>

      <Modal
        visible={formVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setFormVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {editingRequest ? "Edit Pengajuan Cuti" : "Form Pengajuan Cuti"}
              </Text>

              <Text style={styles.inputLabel}>Jenis cuti *</Text>
              <TextInput
                style={styles.input}
                value={form.type}
                onChangeText={(type) => setForm((current) => ({ ...current, type }))}
                placeholder="Contoh: Cuti Tahunan"
                maxLength={100}
              />

              <DatePickerField
                label="Tanggal mulai *"
                value={form.start_date}
                placeholder="Pilih tanggal mulai"
                onChange={(start_date) =>
                  setForm((current) => ({
                    ...current,
                    start_date,
                    end_date:
                      current.end_date && current.end_date < start_date
                        ? start_date
                        : current.end_date,
                  }))
                }
              />

              <DatePickerField
                label="Tanggal selesai *"
                value={form.end_date}
                placeholder="Pilih tanggal selesai"
                minDate={form.start_date || undefined}
                onChange={(end_date) =>
                  setForm((current) => ({ ...current, end_date }))
                }
              />

              <Text style={styles.inputLabel}>Alasan *</Text>
              <TextInput
                style={[styles.input, styles.reasonInput]}
                value={form.reason}
                onChangeText={(reason) => setForm((current) => ({ ...current, reason }))}
                placeholder="Tuliskan alasan pengajuan cuti"
                multiline
                maxLength={1000}
              />

              <View style={styles.modalActions}>
                <Pressable
                  style={({ pressed }) => [
                    styles.modalButton,
                    styles.cancelButton,
                    pressed && styles.cancelButtonPressed,
                    isSaving && styles.buttonDisabled,
                  ]}
                  onPress={() => setFormVisible(false)}
                  disabled={isSaving}
                >
                  <Text style={styles.cancelText}>Batal</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [
                    styles.modalButton,
                    styles.saveButton,
                    pressed && styles.primaryButtonPressed,
                    isSaving && styles.buttonDisabled,
                  ]}
                  onPress={() => void handleSave()}
                  disabled={isSaving}
                >
                  <Text style={styles.saveText}>
                    {isSaving ? "Menyimpan..." : "Simpan"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={requestToAccept !== null}
        animationType="fade"
        transparent
        onRequestClose={() => {
          if (!isSaving) setRequestToAccept(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Terima pengajuan cuti?</Text>
            <Text style={styles.confirmationText}>
              {`Pengajuan "${requestToAccept?.type}" akan ditandai sebagai diterima.`}
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.modalButton,
                  styles.cancelButton,
                  pressed && styles.cancelButtonPressed,
                  isSaving && styles.buttonDisabled,
                ]}
                onPress={() => setRequestToAccept(null)}
                disabled={isSaving}
              >
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.modalButton,
                  styles.acceptModalButton,
                  pressed && styles.acceptModalButtonPressed,
                  isSaving && styles.buttonDisabled,
                ]}
                onPress={() => void confirmAccept()}
                disabled={isSaving}
              >
                <Text style={styles.acceptModalButtonText}>
                  {isSaving ? "Memproses..." : "Terima"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

export default function LeaveScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.title}>Pengajuan Cuti</Text>
        <Text style={styles.subtitle}>
          Daftar pengajuan cuti sesuai akses akun Anda
        </Text>
      </View>
      <LeaveContent />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F3F4F6" },
  header: { backgroundColor: "#1E1B4B", padding: 20 },
  title: { color: "#FFFFFF", fontSize: 22, fontWeight: "700" },
  subtitle: { color: "#C7D2FE", fontSize: 13, marginTop: 4 },
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 8 },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sectionTitle: { color: "#111827", fontSize: 18, fontWeight: "700" },
  primaryButton: {
    backgroundColor: "#4F46E5",
    borderRadius: 10,
    minHeight: 44,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  loader: { marginTop: 48 },
  footerLoader: { marginVertical: 16 },
  listContent: { paddingBottom: 28, flexGrow: 1 },
  listHeader: { gap: 12, marginBottom: 12 },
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
  queueSection: { gap: 8 },
  queueHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  queueTitle: { color: "#3730A3", fontWeight: "700", fontSize: 13 },
  retryQueueButton: {
    backgroundColor: "#E0E7FF",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  retryQueueText: { color: "#3730A3", fontWeight: "700", fontSize: 12 },
  queuedCard: {
    backgroundColor: "#EEF2FF",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#C7D2FE",
  },
  queuedBadge: {
    backgroundColor: "#E0E7FF",
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  queuedBadgeText: { color: "#3730A3", fontWeight: "700", fontSize: 11 },
  requestCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  requestHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  requestType: { color: "#1F2937", fontSize: 16, fontWeight: "700", flex: 1 },
  statusBadge: { borderRadius: 20, paddingHorizontal: 9, paddingVertical: 4 },
  pendingBadge: { backgroundColor: "#FEF3C7" },
  processedBadge: { backgroundColor: "#D1FAE5" },
  statusText: { fontWeight: "700", fontSize: 11 },
  pendingText: { color: "#92400E", fontWeight: "700", fontSize: 11 },
  processedText: { color: "#065F46" },
  applicant: { color: "#6B7280", marginTop: 8, fontSize: 12 },
  dates: { color: "#4B5563", marginTop: 10, fontSize: 13 },
  reason: { color: "#6B7280", marginTop: 6, lineHeight: 20 },
  requestActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 14,
  },
  secondaryButton: { backgroundColor: "#E0E7FF", borderRadius: 8, minHeight: 40, paddingHorizontal: 16, justifyContent: "center" },
  secondaryButtonText: { color: "#3730A3", fontWeight: "700" },
  deleteButton: { backgroundColor: "#FEE2E2", borderRadius: 8, minHeight: 40, paddingHorizontal: 16, justifyContent: "center" },
  deleteButtonText: { color: "#991B1B", fontWeight: "700" },
  acceptButton: { backgroundColor: "#059669", borderRadius: 8, minHeight: 40, paddingHorizontal: 16, justifyContent: "center" },
  acceptButtonPressed: { backgroundColor: "#047857" },
  acceptButtonText: { color: "#FFFFFF", fontWeight: "700" },
  emptyCard: {
    marginTop: 22,
    padding: 22,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    alignItems: "center",
  },
  emptyTitle: { color: "#374151", fontWeight: "700", fontSize: 16 },
  emptySubtitle: { color: "#6B7280", marginTop: 7, textAlign: "center" },
  errorBox: {
    backgroundColor: "#FEE2E2",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  errorText: { color: "#991B1B" },
  successBox: {
    backgroundColor: "#D1FAE5",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  successText: { color: "#065F46" },
  retryText: { color: "#3730A3", fontWeight: "700", marginTop: 8 },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "rgba(17, 24, 39, 0.6)",
    padding: 18,
  },
  modalScroll: { flexGrow: 1, justifyContent: "center" },
  modalCard: { backgroundColor: "#FFFFFF", borderRadius: 14, padding: 20 },
  modalTitle: { color: "#111827", fontSize: 20, fontWeight: "700", marginBottom: 18 },
  confirmationText: { color: "#4B5563", lineHeight: 20 },
  inputLabel: { color: "#374151", fontSize: 13, fontWeight: "600", marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#111827",
  },
  reasonInput: { height: 84, textAlignVertical: "top" },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 20 },
  modalButton: { borderRadius: 8, paddingHorizontal: 16, paddingVertical: 11 },
  cancelButton: { backgroundColor: "#E5E7EB" },
  cancelText: { color: "#374151", fontWeight: "700" },
  saveButton: { backgroundColor: "#4F46E5", minHeight: 44, justifyContent: "center" },
  saveText: { color: "#FFFFFF", fontWeight: "700" },
  acceptModalButton: { backgroundColor: "#059669", minHeight: 44, justifyContent: "center" },
  acceptModalButtonPressed: { backgroundColor: "#047857" },
  acceptModalButtonText: { color: "#FFFFFF", fontWeight: "700" },
  buttonPressed: { opacity: 0.88 },
  primaryButtonPressed: { backgroundColor: "#4338CA" },
  secondaryButtonPressed: { backgroundColor: "#C7D2FE" },
  deleteButtonPressed: { backgroundColor: "#FECACA" },
  cancelButtonPressed: { backgroundColor: "#D1D5DB" },
  textButtonPressed: { opacity: 0.65 },
  buttonDisabled: { opacity: 0.55 },
});
