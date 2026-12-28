import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { LeaveContent } from "@/app/(app)/leave";
import { AttendanceScreen } from "@/features/attendance/AttendanceScreen";
import {
  canAccessEmployeeDirectory,
  getTrustedAccessRole,
} from "@/lib/authorization";
import {
  getRegisteredEmployees,
  type RegisteredEmployee,
} from "@/services/employeeApi";
import { getMyAttendanceSummary } from "@/services/attendanceApi";
import { getMyPendingLeaveRequestCount } from "@/services/leaveRequestApi";
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export interface Employee {
  key: string;
  id: string;
  name: string;
  division: string;
  role: string;
  email: string;
  avatarBg: string;
  status: "Active" | "On Leave" | "Remote";
}

const AVATAR_COLORS = [
  "#4F46E5",
  "#EC4899",
  "#10B981",
  "#F59E0B",
  "#3B82F6",
  "#8B5CF6",
];

const ALL_DIVISIONS_LABEL = "Semua";

const mapRegisteredEmployeeToEmployee = (
  user: RegisteredEmployee,
  index: number,
): Employee => ({
  key: user.id,
  id: `EMP-${user.id.slice(0, 8).toUpperCase()}`,
  name: user.full_name,
  division: user.division,
  role: user.role,
  email: user.email,
  avatarBg: AVATAR_COLORS[index % AVATAR_COLORS.length],
  status: "Active",
});

export default function HRISApp() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const accessRole = getTrustedAccessRole(user?.app_metadata);
  const canAccessDirectory = canAccessEmployeeDirectory(accessRole);
  const [activeTab, setActiveTab] = useState<
    "directory" | "attendance" | "leave" | "profile"
  >(canAccessDirectory ? "directory" : "attendance");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDivision, setSelectedDivision] = useState(ALL_DIVISIONS_LABEL);
  const [isLoading, setIsLoading] = useState(canAccessDirectory);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [employeeStats, setEmployeeStats] = useState<{
    userId: string | null;
    todayStatus: string | null;
    monthAttendanceCount: number;
    pendingLeaveCount: number;
  } | null>(null);
  const [employeeStatsError, setEmployeeStatsError] = useState<{
    userId: string | null;
    message: string;
  } | null>(null);
  const [employeeStatsRetryKey, setEmployeeStatsRetryKey] = useState(0);

  const refreshRegisteredEmployees = useCallback(async () => {
    if (!canAccessDirectory) {
      return;
    }

    setIsRefreshing(true);
    setDirectoryError(null);

    try {
      const registeredUsers = await getRegisteredEmployees();
      setEmployees(registeredUsers.map(mapRegisteredEmployeeToEmployee));
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Data pegawai terdaftar gagal dimuat.";
      setDirectoryError(message);
      setEmployees([]);
    } finally {
      setIsRefreshing(false);
    }
  }, [canAccessDirectory]);

  useEffect(() => {
    if (!canAccessDirectory) {
      return;
    }

    let isMounted = true;

    const loadInitialEmployees = async () => {
      try {
        const registeredUsers = await getRegisteredEmployees();
        if (!isMounted) {
          return;
        }
        setDirectoryError(null);
        setEmployees(registeredUsers.map(mapRegisteredEmployeeToEmployee));
      } catch (error) {
        if (!isMounted) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : "Data pegawai terdaftar gagal dimuat.";
        setDirectoryError(message);
        setEmployees([]);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadInitialEmployees();
    return () => {
      isMounted = false;
    };
  }, [canAccessDirectory]);

  useEffect(() => {
    if (canAccessDirectory) {
      return;
    }

    let isMounted = true;
    const statsUserId = user?.id ?? null;

    void Promise.all([
      getMyAttendanceSummary(),
      getMyPendingLeaveRequestCount(),
    ])
      .then(([attendanceSummary, pendingLeaveCount]) => {
        if (!isMounted) {
          return;
        }
        setEmployeeStats({
          userId: statsUserId,
          todayStatus: attendanceSummary.todayStatus,
          monthAttendanceCount: attendanceSummary.monthCount,
          pendingLeaveCount,
        });
      })
      .catch((error: unknown) => {
        if (!isMounted) {
          return;
        }
        setEmployeeStatsError({
          userId: statsUserId,
          message:
            error instanceof Error
              ? error.message
              : "Gagal memuat ringkasan presensi dan cuti.",
        });
      });

    return () => {
      isMounted = false;
    };
  }, [canAccessDirectory, employeeStatsRetryKey, user?.id]);

  const currentStatsUserId = user?.id ?? null;
  const currentEmployeeStats =
    employeeStats?.userId === currentStatsUserId ? employeeStats : null;
  const currentEmployeeStatsError =
    employeeStatsError?.userId === currentStatsUserId
      ? employeeStatsError.message
      : null;
  const employeeStatsLoading =
    !canAccessDirectory &&
    currentEmployeeStats === null &&
    currentEmployeeStatsError === null;

  const registeredDivisions = useMemo(() => {
    const uniqueDivisions = Array.from(
      new Set(
        employees
          .map((emp) => emp.division.trim())
          .filter((division) => division.length > 0),
      ),
    ).sort((a, b) => a.localeCompare(b, "id"));

    return uniqueDivisions;
  }, [employees]);

  const divisions = useMemo(
    () => [ALL_DIVISIONS_LABEL, ...registeredDivisions],
    [registeredDivisions],
  );

  const activeDivision = divisions.includes(selectedDivision)
    ? selectedDivision
    : ALL_DIVISIONS_LABEL;

  const filteredEmployees = employees.filter((emp) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      query.length === 0 ||
      emp.name.toLowerCase().includes(query) ||
      emp.role.toLowerCase().includes(query) ||
      emp.division.toLowerCase().includes(query) ||
      emp.email.toLowerCase().includes(query) ||
      emp.id.toLowerCase().includes(query);
    const matchesDivision =
      activeDivision === ALL_DIVISIONS_LABEL ||
      emp.division === activeDivision;
    return matchesSearch && matchesDivision;
  });
  const metadata = user?.user_metadata ?? {};
  const profileName =
    typeof metadata.full_name === "string" && metadata.full_name.trim()
      ? metadata.full_name.trim()
      : user?.email?.split("@")[0] ?? "Pengguna";
  const profileDivision =
    typeof metadata.division === "string" && metadata.division.trim()
      ? metadata.division.trim()
      : "Belum ditentukan";
  const profileRole =
    typeof metadata.role === "string" && metadata.role.trim()
      ? metadata.role.trim()
      : "Pegawai";
  const profileEmployee: Employee = {
    key: user?.id ?? "profile",
    id: user?.id ? `USR-${user.id.substring(0, 8).toUpperCase()}` : "-",
    name: profileName,
    division: profileDivision,
    role: profileRole,
    email: user?.email ?? "-",
    avatarBg: "#4F46E5",
    status: "Active",
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

  const handleSignOut = async () => {
    const result = await signOut();
    if (result.error) Alert.alert("Gagal keluar", result.error);
  };

  const renderEmployeeCard = ({ item }: { item: Employee }) => {
    const getStatusStyle = (status: Employee["status"]) => {
      switch (status) {
        case "Active":
          return { bg: "#DEF7EC", text: "#03543F" };
        case "Remote":
          return { bg: "#E1EFFE", text: "#1E40AF" };
        case "On Leave":
          return { bg: "#FEECDC", text: "#9A3412" };
        default:
          return { bg: "#F3F4F6", text: "#374151" };
      }
    };

    const statusStyle = getStatusStyle(item.status);

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View
            style={[styles.avatarContainer, { backgroundColor: item.avatarBg }]}
          >
            <Text style={styles.avatarText}>{getInitials(item.name)}</Text>
          </View>

          <View style={styles.employeeMainInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.employeeName}>{item.name}</Text>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: statusStyle.bg },
                ]}
              >
                <Text style={[styles.statusText, { color: statusStyle.text }]}>
                  {item.status}
                </Text>
              </View>
            </View>

            <Text style={styles.employeeRole}>{item.role}</Text>

            <View style={styles.divisionBadge}>
              <Text style={styles.divisionText}>{item.division}</Text>
            </View>
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.cardFooter}>
          <Text style={styles.employeeIdText}>ID: {item.id}</Text>

          <Pressable
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: pressed ? "#4338CA" : "#4F46E5",
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
            onPress={() => {
              if (!canAccessDirectory) {
                Alert.alert(
                  "Akses Ditolak",
                  "Hanya manager ke atas yang dapat melihat detail pegawai.",
                );
                return;
              }
              router.push({
                pathname: "/employee/[id]",
                params: {
                  id: item.id,
                  name: item.name,
                  role: item.role,
                  division: item.division,
                  email: item.email,
                  status: item.status,
                  avatarBg: item.avatarBg,
                },
              });
            }}
          >
            <Text style={styles.actionButtonText}>Lihat Detail</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeContainer} edges={["top", "left", "right"]}>
      <StatusBar barStyle="light-content" />

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingTitle}>Memuat data HRIS...</Text>
          <Text style={styles.loadingSubtitle}>Mohon tunggu sebentar</Text>
        </View>
      ) : (
        <>
          <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View>
            <Text style={styles.headerTitle}>HRIS Mobile App</Text>
            <Text style={styles.headerSubtitle}>
              Employee Management System
            </Text>
          </View>
        </View>

        <View style={styles.statsContainer}>
          {canAccessDirectory ? (
            <>
              <View style={styles.statBox}>
                <Text style={styles.statNumber}>{employees.length}</Text>
                <Text style={styles.statLabel}>Total Pegawai</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.statNumber}>
                  {registeredDivisions.length}
                </Text>
                <Text style={styles.statLabel}>Divisi</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.statNumber}>
                  {employees.filter((e) => e.status === "Active").length}
                </Text>
                <Text style={styles.statLabel}>Aktif</Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.statBox}>
                <Text style={styles.personalStatNumber}>
                  {employeeStatsLoading
                    ? "..."
                    : currentEmployeeStatsError
                      ? "-"
                      : currentEmployeeStats?.todayStatus ?? "Belum"}
                </Text>
                <Text style={styles.statLabel}>Presensi Hari Ini</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.personalStatNumber}>
                  {employeeStatsLoading
                    ? "..."
                    : currentEmployeeStatsError
                      ? "-"
                      : currentEmployeeStats?.monthAttendanceCount ?? 0}
                </Text>
                <Text style={styles.statLabel}>Presensi Bulan Ini</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.personalStatNumber}>
                  {employeeStatsLoading
                    ? "..."
                    : currentEmployeeStatsError
                      ? "-"
                      : currentEmployeeStats?.pendingLeaveCount ?? 0}
                </Text>
                <Text style={styles.statLabel}>Cuti Menunggu</Text>
              </View>
            </>
          )}
        </View>
        {!canAccessDirectory && currentEmployeeStatsError ? (
          <View style={styles.statsError} accessibilityRole="alert">
            <Text style={styles.statsErrorText}>
              {currentEmployeeStatsError}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setEmployeeStats(null);
                setEmployeeStatsError(null);
                setEmployeeStatsRetryKey((current) => current + 1);
              }}
            >
              <Text style={styles.statsRetryText}>Coba lagi</Text>
            </Pressable>
          </View>
        ) : null}
          </View>
          <View style={styles.tabBarContainer}>
        {canAccessDirectory ? (
          <Pressable
            style={[
              styles.tabButton,
              activeTab === "directory" && styles.tabButtonActive,
            ]}
            onPress={() => setActiveTab("directory")}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === "directory" && styles.tabTextActive,
              ]}
            >
              Direktori
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          style={[
            styles.tabButton,
            activeTab === "attendance" && styles.tabButtonActive,
          ]}
          onPress={() => setActiveTab("attendance")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "attendance" && styles.tabTextActive,
            ]}
          >
            Presensi
          </Text>
        </Pressable>
        <Pressable
          style={[
            styles.tabButton,
            activeTab === "leave" && styles.tabButtonActive,
          ]}
          onPress={() => setActiveTab("leave")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "leave" && styles.tabTextActive,
            ]}
          >
            Pengajuan Cuti
          </Text>
        </Pressable>
        <Pressable
          style={[
            styles.tabButton,
            activeTab === "profile" && styles.tabButtonActive,
          ]}
          onPress={() => setActiveTab("profile")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "profile" && styles.tabTextActive,
            ]}
          >
            Profil
          </Text>
        </Pressable>
          </View>
          <View style={styles.contentContainer}>
        {activeTab === "directory" && canAccessDirectory && (
          <>
            <View style={styles.searchSection}>
              <TextInput
                style={styles.searchInput}
                placeholder="Cari nama, divisi, role, email, atau ID..."
                placeholderTextColor="#9CA3AF"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <View style={styles.filterSection}>
              <FlatList
                horizontal
                showsHorizontalScrollIndicator={false}
                data={divisions}
                keyExtractor={(item) => item}
                renderItem={({ item }) => {
                  const isSelected = activeDivision === item;
                  return (
                    <Pressable
                      style={[
                        styles.filterChip,
                        { backgroundColor: isSelected ? "#4F46E5" : "#E0E7FF" },
                      ]}
                      onPress={() => setSelectedDivision(item)}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          { color: isSelected ? "#FFFFFF" : "#3730A3" },
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>

            {directoryError ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyTitle}>
                  Gagal Memuat Direktori Pegawai
                </Text>
                <Text style={styles.emptySubtitle}>{directoryError}</Text>
                <Pressable
                  style={styles.retryButton}
                  onPress={() => void refreshRegisteredEmployees()}
                >
                  <Text style={styles.retryButtonText}>Coba Lagi</Text>
                </Pressable>
              </View>
            ) : (
              <FlatList
                data={filteredEmployees}
                keyExtractor={(item) => item.key}
                renderItem={renderEmployeeCard}
                refreshing={isRefreshing}
                onRefresh={() => void refreshRegisteredEmployees()}
                contentContainerStyle={styles.listContent}
                ListEmptyComponent={
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyTitle}>Data Tidak Ditemukan</Text>
                    <Text style={styles.emptySubtitle}>
                      {employees.length === 0
                        ? "Belum ada pegawai yang terdaftar."
                        : "Tidak ada pegawai yang sesuai dengan pencarian atau filter divisi."}
                    </Text>
                  </View>
                }
              />
            )}
          </>
        )}
        {activeTab === "attendance" && (
          <AttendanceScreen />
        )}
        {activeTab === "leave" && (
          <View style={styles.leaveTabContainer}>
            <LeaveContent />
          </View>
        )}
        {activeTab === "profile" && (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <Text style={styles.sectionHeaderTitle}>Data Profil</Text>
            {profileEmployee && (
              <View style={styles.profileCard}>
                <View style={styles.profileHeader}>
                  <View
                    style={[
                      styles.profileAvatar,
                      { backgroundColor: profileEmployee.avatarBg },
                    ]}
                  >
                    <Text style={styles.profileInitials}>
                      {getInitials(profileEmployee.name)}
                    </Text>
                  </View>
                  <View style={styles.profileIdentity}>
                    <Text style={styles.profileName}>
                      {profileEmployee.name}
                    </Text>
                    <Text style={styles.profileRole}>
                      {profileEmployee.role}
                    </Text>
                  </View>
                </View>

                <View style={styles.profileDivider} />
                <View style={styles.profileRow}>
                  <Text style={styles.profileLabel}>ID Pegawai</Text>
                  <Text style={styles.profileValue}>{profileEmployee.id}</Text>
                </View>
                <View style={styles.profileRow}>
                  <Text style={styles.profileLabel}>Divisi</Text>
                  <Text style={styles.profileValue}>
                    {profileEmployee.division}
                  </Text>
                </View>
                <View style={styles.profileRow}>
                  <Text style={styles.profileLabel}>Email</Text>
                  <Text style={styles.profileValue}>
                    {profileEmployee.email}
                  </Text>
                </View>
                <View style={styles.profileRow}>
                  <Text style={styles.profileLabel}>Status</Text>
                  <Text style={styles.profileValue}>
                    {profileEmployee.status}
                  </Text>
                </View>
                <View style={styles.profileDivider} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/(app)/push" as never)}
                  style={({ pressed }) => [
                    styles.profilePushButton,
                    pressed && styles.profilePushButtonPressed,
                  ]}
                >
                  <Text style={styles.profilePushText}>Uji Remote Push</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Keluar dari akun"
                  onPress={() => void handleSignOut()}
                  style={({ pressed }) => [
                    styles.profileSignOutButton,
                    pressed && styles.profileSignOutButtonPressed,
                  ]}
                >
                  <Text style={styles.profileSignOutText}>Keluar dari Akun</Text>
                </Pressable>
              </View>
            )}
          </ScrollView>
        )}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: "#1E1B4B",
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F3F4F6",
  },
  loadingTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1E1B4B",
  },
  loadingSubtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 6,
  },
  header: {
    backgroundColor: "#1E1B4B",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#A5B4FC",
    marginTop: 2,
  },
  addEmployeeBtnHeader: {
    backgroundColor: "#4F46E5",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  addEmployeeBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  statsContainer: {
    flexDirection: "row",
    backgroundColor: "#312E81",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    justifyContent: "space-around",
    alignItems: "center",
  },
  statBox: {
    alignItems: "center",
    flex: 1,
  },
  statNumber: {
    fontSize: 18,
    fontWeight: "700",
    color: "#818CF8",
  },
  personalStatNumber: {
    fontSize: 14,
    fontWeight: "700",
    color: "#818CF8",
    textAlign: "center",
  },
  statLabel: {
    fontSize: 11,
    color: "#C7D2FE",
    marginTop: 2,
    textAlign: "center",
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: "#4338CA",
  },
  statsError: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
  },
  statsErrorText: {
    color: "#FECACA",
    fontSize: 11,
    flex: 1,
    marginRight: 8,
  },
  statsRetryText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },

  tabBarContainer: {
    flexDirection: "row",
    backgroundColor: "#1E1B4B",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabButtonActive: {
    borderBottomColor: "#818CF8",
  },
  tabText: {
    fontSize: 13,
    color: "#9CA3AF",
    fontWeight: "500",
  },
  tabTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },

  contentContainer: {
    flex: 1,
    backgroundColor: "#F3F4F6",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
  },
  leaveTabContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  searchSection: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  searchInput: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: "#1F2937",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    elevation: 1,
  },
  filterSection: {
    paddingLeft: 20,
    marginBottom: 12,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  avatarText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
  },
  employeeMainInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 2,
  },
  employeeName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "600",
  },
  employeeRole: {
    fontSize: 12,
    color: "#4B5563",
    marginBottom: 4,
  },
  divisionBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  divisionText: {
    fontSize: 10,
    color: "#6B7280",
    fontWeight: "500",
  },
  cardDivider: {
    height: 1,
    backgroundColor: "#F3F4F6",
    marginVertical: 10,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  employeeIdText: {
    fontSize: 11,
    color: "#9CA3AF",
    fontWeight: "500",
  },
  actionButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  actionButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 12,
    color: "#9CA3AF",
    textAlign: "center",
    paddingHorizontal: 24,
  },
  retryButton: {
    marginTop: 14,
    backgroundColor: "#4F46E5",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },

  clockCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    elevation: 3,
  },
  clockCardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
  },
  clockCardSubtitle: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
    marginBottom: 10,
  },
  liveClockLabel: {
    fontSize: 11,
    color: "#9CA3AF",
    marginTop: 2,
  },
  liveClock: {
    fontSize: 30,
    fontWeight: "700",
    color: "#4F46E5",
    letterSpacing: 1,
    marginTop: 4,
    marginBottom: 16,
  },
  clockStatusBox: {
    backgroundColor: "#F9FAFB",
    width: "100%",
    padding: 12,
    borderRadius: 10,
    alignItems: "center",
    marginBottom: 16,
  },
  clockStatusLabel: {
    fontSize: 11,
    color: "#9CA3AF",
  },
  clockStatusValue: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: 4,
  },
  clockButton: {
    width: "100%",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  clockButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
    letterSpacing: 0.5,
  },

  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1F2937",
    marginBottom: 12,
  },
  logCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  logInfo: {
    flex: 1,
  },
  logDate: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
  },
  logTime: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
  },
  logStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  logStatusText: {
    fontSize: 11,
    fontWeight: "600",
  },

  leaveHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  addLeaveBtn: {
    backgroundColor: "#4F46E5",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addLeaveBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  leaveCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  leaveTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  leaveType: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  leaveDates: {
    fontSize: 12,
    color: "#4B5563",
    fontWeight: "500",
    marginBottom: 4,
  },
  leaveReason: {
    fontSize: 12,
    color: "#6B7280",
    fontStyle: "italic",
  },

  profileCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  profileAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  profileInitials: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "700",
  },
  profileIdentity: {
    flex: 1,
  },
  profileName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  profileRole: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 3,
  },
  profileDivider: {
    height: 1,
    backgroundColor: "#E5E7EB",
    marginVertical: 14,
  },
  profileRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 8,
    gap: 12,
  },
  profileLabel: {
    fontSize: 12,
    color: "#6B7280",
  },
  profileValue: {
    flex: 1,
    fontSize: 12,
    color: "#1F2937",
    fontWeight: "600",
    textAlign: "right",
  },
  profileSignOutButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 16,
  },
  profilePushButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  profilePushButtonPressed: {
    backgroundColor: "#C7D2FE",
  },
  profilePushText: {
    color: "#3730A3",
    fontWeight: "700",
  },
  profileSignOutButtonPressed: {
    backgroundColor: "#FECACA",
  },
  profileSignOutText: {
    color: "#B91C1C",
    fontWeight: "700",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    elevation: 5,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 6,
    marginTop: 10,
  },
  modalInput: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: "#111827",
  },
  divisionPickerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  pickerChip: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  pickerChipActive: {
    backgroundColor: "#4F46E5",
    borderColor: "#4F46E5",
  },
  pickerChipText: {
    fontSize: 11,
    color: "#4B5563",
  },
  pickerChipTextActive: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 20,
  },
  modalBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  modalBtnCancel: {
    backgroundColor: "#F3F4F6",
  },
  modalBtnCancelText: {
    color: "#4B5563",
    fontWeight: "600",
    fontSize: 13,
  },
  modalBtnSubmit: {
    backgroundColor: "#4F46E5",
  },
  modalBtnSubmitText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 13,
  },
});
