import { supabase } from "@/lib/supabase";
import type { Database } from "@/types/database";

export type AttendanceRecord =
  Database["public"]["Tables"]["attendance_records"]["Row"];

export type CheckInInput = {
  userId: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  authMethod: "Face ID" | "Fingerprint";
};

const ATTENDANCE_COLUMNS =
  "id, user_id, work_date, check_in, check_out, status, latitude, longitude, accuracy, auth_method, created_at";

function getAttendanceErrorMessage(message: string, code?: string): string {
  if (code === "42703" || /schema cache/i.test(message)) {
    return "Kolom GPS/biometrik belum tersedia di Supabase. Jalankan migration 003_attendance_location_auth_method.sql setelah migration 002, lalu muat ulang aplikasi.";
  }

  return message;
}

export async function getAttendanceRecords(
  userId: string,
): Promise<AttendanceRecord[]> {
  const { data, error } = await supabase
    .from("attendance_records")
    .select(ATTENDANCE_COLUMNS)
    .eq("user_id", userId)
    .order("work_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(
      `Gagal memuat riwayat presensi: ${getAttendanceErrorMessage(error.message, error.code)}`,
    );
  }

  return data as AttendanceRecord[];
}

export async function submitCheckIn(
  input: CheckInInput,
): Promise<AttendanceRecord> {
  const now = new Date();
  const isLate =
    now.getHours() > 8 || (now.getHours() === 8 && now.getMinutes() > 30);

  const { data, error } = await supabase
    .from("attendance_records")
    .insert({
      user_id: input.userId,
      work_date: now.toISOString().slice(0, 10),
      check_in: now.toISOString(),
      check_out: null,
      status: isLate ? "Terlambat" : "Tepat Waktu",
      latitude: input.latitude,
      longitude: input.longitude,
      accuracy: input.accuracy,
      auth_method: input.authMethod,
    })
    .select(ATTENDANCE_COLUMNS)
    .single();

  if (error) {
    throw new Error(
      `Gagal menyimpan check-in: ${getAttendanceErrorMessage(error.message, error.code)}`,
    );
  }

  return data as AttendanceRecord;
}

export async function clockOut(
  userId: string,
  recordId: string,
): Promise<AttendanceRecord> {
  const { data, error } = await supabase
    .from("attendance_records")
    .update({ check_out: new Date().toISOString() })
    .eq("id", recordId)
    .eq("user_id", userId)
    .is("check_out", null)
    .select(ATTENDANCE_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Gagal melakukan check-out: ${getAttendanceErrorMessage(error.message, error.code)}`,
    );
  }
  if (!data) {
    throw new Error("Data presensi aktif tidak ditemukan.");
  }

  return data as AttendanceRecord;
}
