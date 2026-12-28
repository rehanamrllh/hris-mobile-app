import { supabase } from "@/lib/supabase";
import type { Database } from "@/types/database";

export type AttendanceRecord = Database["public"]["Tables"]["attendance_records"]["Row"];

const ATTENDANCE_COLUMNS =
  "id, user_id, work_date, check_in, check_out, status, created_at";

export interface MyAttendanceSummary {
  todayStatus: string | null;
  monthCount: number;
}

async function getCurrentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(`Gagal memverifikasi akun: ${error.message}`);
  if (!data.user) throw new Error("Sesi login tidak ditemukan.");
  return data.user.id;
}

function getJakartaAttendanceRanges() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Tidak dapat menentukan tanggal Asia/Jakarta.");
  }

  const utcOffset = 7 * 60 * 60 * 1000;
  const todayStart = Date.UTC(Number(year), Number(month) - 1, Number(day));
  const monthStart = Date.UTC(Number(year), Number(month) - 1, 1);
  const nextMonthStart = Date.UTC(Number(year), Number(month), 1);

  return {
    todayStart: new Date(todayStart - utcOffset).toISOString(),
    tomorrowStart: new Date(
      todayStart + 24 * 60 * 60 * 1000 - utcOffset,
    ).toISOString(),
    monthStart: new Date(monthStart - utcOffset).toISOString(),
    nextMonthStart: new Date(nextMonthStart - utcOffset).toISOString(),
  };
}

export async function getMyAttendanceSummary(): Promise<MyAttendanceSummary> {
  const userId = await getCurrentUserId();
  const ranges = getJakartaAttendanceRanges();

  const [todayResult, monthResult] = await Promise.all([
    supabase
      .from("attendance_records")
      .select("status")
      .eq("user_id", userId)
      .gte("check_in", ranges.todayStart)
      .lt("check_in", ranges.tomorrowStart)
      .order("check_in", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("attendance_records")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("check_in", ranges.monthStart)
      .lt("check_in", ranges.nextMonthStart),
  ]);

  if (todayResult.error) {
    throw new Error(
      `Gagal memuat status presensi hari ini: ${todayResult.error.message}`,
    );
  }
  if (monthResult.error) {
    throw new Error(
      `Gagal menghitung presensi bulan ini: ${monthResult.error.message}`,
    );
  }

  return {
    todayStatus: todayResult.data?.status ?? null,
    monthCount: monthResult.count ?? 0,
  };
}

export async function getMyAttendanceRecords(): Promise<AttendanceRecord[]> {
  const userId = await getCurrentUserId();
  const { data, error } = await supabase
    .from("attendance_records")
    .select(ATTENDANCE_COLUMNS)
    .eq("user_id", userId)
    .order("work_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Gagal memuat presensi: ${error.message}`);
  return data as AttendanceRecord[];
}

export async function clockIn(status: "Tepat Waktu" | "Terlambat") {
  const userId = await getCurrentUserId();
  const now = new Date();
  const workDate = now.toISOString().slice(0, 10);
  const checkIn = now.toISOString();

  const { data: existing } = await supabase
    .from("attendance_records")
    .select(ATTENDANCE_COLUMNS)
    .eq("user_id", userId)
    .eq("work_date", workDate)
    .is("check_out", null)
    .maybeSingle();

  if (existing) {
    return existing as AttendanceRecord;
  }

  const { data, error } = await supabase
    .from("attendance_records")
    .insert({
      user_id: userId,
      work_date: workDate,
      check_in: checkIn,
      check_out: null,
      status,
    })
    .select(ATTENDANCE_COLUMNS)
    .single();

  if (error) throw new Error(`Gagal melakukan clock-in: ${error.message}`);
  return data as AttendanceRecord;
}

export async function clockOut(recordId: string): Promise<AttendanceRecord> {
  const userId = await getCurrentUserId();
  const { data, error } = await supabase
    .from("attendance_records")
    .update({ check_out: new Date().toISOString() })
    .eq("id", recordId)
    .eq("user_id", userId)
    .is("check_out", null)
    .select(ATTENDANCE_COLUMNS)
    .maybeSingle();

  if (error) throw new Error(`Gagal melakukan clock-out: ${error.message}`);
  if (!data) throw new Error("Data presensi aktif tidak ditemukan.");
  return data as AttendanceRecord;
}
