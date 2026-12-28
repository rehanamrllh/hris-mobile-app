import { useMemo, useState } from "react";
import { Calendar } from "lucide-react-native";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const SHORT_MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const WEEKDAY_LABELS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseIsoDate(value: string): { year: number; monthIndex: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, monthIndex, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== monthIndex ||
    date.getDate() !== day
  ) {
    return null;
  }

  return { year, monthIndex, day };
}

export function formatDisplayDate(value: string): string {
  const parsed = parseIsoDate(value);
  if (!parsed) {
    return "";
  }
  return `${parsed.day} ${SHORT_MONTH_NAMES[parsed.monthIndex]} ${parsed.year}`;
}

interface DatePickerFieldProps {
  label: string;
  value: string;
  placeholder?: string;
  minDate?: string;
  onChange: (isoDate: string) => void;
}

export function DatePickerField({
  label,
  value,
  placeholder = "Pilih tanggal",
  minDate,
  onChange,
}: DatePickerFieldProps) {
  const [visible, setVisible] = useState(false);
  const todayIso = getTodayIso();
  const initialDate = parseIsoDate(value) ?? parseIsoDate(minDate ?? "") ?? parseIsoDate(todayIso)!;
  const [viewYear, setViewYear] = useState(initialDate.year);
  const [viewMonth, setViewMonth] = useState(initialDate.monthIndex);

  const openPicker = () => {
    const base =
      parseIsoDate(value) ??
      parseIsoDate(minDate ?? "") ??
      parseIsoDate(getTodayIso())!;
    setViewYear(base.year);
    setViewMonth(base.monthIndex);
    setVisible(true);
  };

  const goToPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((current) => current - 1);
      setViewMonth(11);
    } else {
      setViewMonth((current) => current - 1);
    }
  };

  const goToNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((current) => current + 1);
      setViewMonth(0);
    } else {
      setViewMonth((current) => current + 1);
    }
  };

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];

    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(day);
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handleSelectDay = (day: number) => {
    const iso = toIsoDate(viewYear, viewMonth, day);
    onChange(iso);
    setVisible(false);
  };

  const handleSelectToday = () => {
    const currentToday = getTodayIso();
    if (minDate && currentToday < minDate) {
      return;
    }
    onChange(currentToday);
    setVisible(false);
  };

  const displayText = formatDisplayDate(value);
  const canPickToday = !minDate || todayIso >= minDate;

  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${displayText || placeholder}`}
        onPress={openPicker}
        style={({ pressed }) => [
          styles.fieldButton,
          pressed && styles.fieldButtonPressed,
        ]}
      >
        <Text style={displayText ? styles.valueText : styles.placeholderText}>
          {displayText ? `${displayText} (${value})` : placeholder}
        </Text>
        <Calendar size={18} color="#4F46E5" />
      </Pressable>

      <Modal
        visible={visible}
        animationType="fade"
        transparent
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>{label.replace(/\s*\*$/, "")}</Text>

            <View style={styles.monthHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bulan sebelumnya"
                onPress={goToPrevMonth}
                style={({ pressed }) => [
                  styles.navButton,
                  pressed && styles.navButtonPressed,
                ]}
              >
                <Text style={styles.navButtonText}>‹</Text>
              </Pressable>

              <Text style={styles.monthTitle}>
                {MONTH_NAMES[viewMonth]} {viewYear}
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bulan berikutnya"
                onPress={goToNextMonth}
                style={({ pressed }) => [
                  styles.navButton,
                  pressed && styles.navButtonPressed,
                ]}
              >
                <Text style={styles.navButtonText}>›</Text>
              </Pressable>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAY_LABELS.map((dayName) => (
                <Text key={dayName} style={styles.weekDayText}>
                  {dayName}
                </Text>
              ))}
            </View>

            <View style={styles.grid}>
              {calendarCells.map((day, index) => {
                if (day === null) {
                  return <View key={`empty-${index}`} style={styles.cell} />;
                }

                const iso = toIsoDate(viewYear, viewMonth, day);
                const isSelected = value === iso;
                const isToday = todayIso === iso;
                const isDisabled = Boolean(minDate && iso < minDate);

                return (
                  <Pressable
                    key={iso}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected, disabled: isDisabled }}
                    disabled={isDisabled}
                    onPress={() => handleSelectDay(day)}
                    style={({ pressed }) => [
                      styles.cell,
                      isToday && !isSelected && styles.todayCell,
                      isSelected && styles.selectedCell,
                      pressed && !isDisabled && !isSelected && styles.pressedCell,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        isToday && !isSelected && styles.todayText,
                        isSelected && styles.selectedText,
                        isDisabled && styles.disabledText,
                      ]}
                    >
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.footer}>
              <Pressable
                accessibilityRole="button"
                disabled={!canPickToday}
                onPress={handleSelectToday}
                style={({ pressed }) => [
                  styles.todayButton,
                  !canPickToday && styles.disabledButton,
                  pressed && canPickToday && styles.todayButtonPressed,
                ]}
              >
                <Text style={styles.todayButtonText}>Hari Ini</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setVisible(false)}
                style={({ pressed }) => [
                  styles.closeButton,
                  pressed && styles.closeButtonPressed,
                ]}
              >
                <Text style={styles.closeButtonText}>Tutup</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  label: {
    color: "#374151",
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 6,
    marginTop: 10,
  },
  fieldButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: "#FFFFFF",
    gap: 8,
  },
  fieldButtonPressed: {
    backgroundColor: "#F9FAFB",
    borderColor: "#4F46E5",
  },
  valueText: {
    color: "#111827",
    fontSize: 14,
  },
  placeholderText: {
    color: "#9CA3AF",
    fontSize: 14,
  },
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(17, 24, 39, 0.6)",
    padding: 20,
  },
  dialog: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
  },
  dialogTitle: {
    color: "#111827",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 12,
    textAlign: "center",
  },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
  },
  navButtonPressed: {
    backgroundColor: "#C7D2FE",
  },
  navButtonText: {
    color: "#3730A3",
    fontSize: 22,
    fontWeight: "700",
    lineHeight: 24,
  },
  monthTitle: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "700",
  },
  weekRow: {
    flexDirection: "row",
    marginBottom: 6,
  },
  weekDayText: {
    width: "14.2857%",
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    color: "#6B7280",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cell: {
    width: "14.2857%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
  },
  todayCell: {
    borderWidth: 1,
    borderColor: "#4F46E5",
  },
  selectedCell: {
    backgroundColor: "#4F46E5",
  },
  pressedCell: {
    backgroundColor: "#EEF2FF",
  },
  dayText: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "500",
  },
  todayText: {
    color: "#4F46E5",
    fontWeight: "700",
  },
  selectedText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  disabledText: {
    color: "#D1D5DB",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
    gap: 10,
  },
  todayButton: {
    backgroundColor: "#EEF2FF",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  todayButtonPressed: {
    backgroundColor: "#C7D2FE",
  },
  todayButtonText: {
    color: "#3730A3",
    fontWeight: "600",
    fontSize: 13,
  },
  closeButton: {
    backgroundColor: "#E5E7EB",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  closeButtonPressed: {
    backgroundColor: "#D1D5DB",
  },
  closeButtonText: {
    color: "#374151",
    fontWeight: "600",
    fontSize: 13,
  },
  disabledButton: {
    opacity: 0.45,
  },
});
