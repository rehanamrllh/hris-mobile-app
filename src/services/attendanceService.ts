import { supabase } from "@/lib/supabase";
import type { Database } from "@/types/database";

export type AttendanceRecord =
  Database["public"]["Tables"]["attendance_records"]["Row"];

export type AttendanceCursor = {
  work_date: string;
  created_at: string;
  id: string;
};

export type AttendancePage = {
  items: AttendanceRecord[];
  nextCursor: AttendanceCursor | null;
  hasMore: boolean;
};

export type CheckInInput = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  authMethod: "Face ID" | "Fingerprint";
};

const ATTENDANCE_COLUMNS =
  "id, user_id, work_date, check_in, check_out, status, latitude, longitude, accuracy, auth_method, created_at";
export const ATTENDANCE_PAGE_SIZE = 20;

function getAttendanceErrorMessage(message: string, code?: string): string {
  if (code === "42703" || /schema cache/i.test(message)) {
    return "Skema presensi belum lengkap di Supabase. Jalankan migration 003 dan 009, lalu muat ulang aplikasi.";
  }

  return message;
}

export async function getAttendanceRecordsPage(
  userId: string,
  cursor: AttendanceCursor | null = null,
  pageSize: number = ATTENDANCE_PAGE_SIZE,
): Promise<AttendancePage> {
  let query = supabase
    .from("attendance_records")
    .select(ATTENDANCE_COLUMNS)
    .eq("user_id", userId)
    .order("work_date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize + 1);

  if (cursor) {
    query = query.or(
      `work_date.lt.${cursor.work_date},and(work_date.eq.${cursor.work_date},created_at.lt.${cursor.created_at}),and(work_date.eq.${cursor.work_date},created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
    );
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(
      `Gagal memuat riwayat presensi: ${getAttendanceErrorMessage(error.message, error.code)}`,
    );
  }

  const rows = (data ?? []) as AttendanceRecord[];
  const hasMore = rows.length > pageSize;
  const items = hasMore ? rows.slice(0, pageSize) : rows;
  const last = items[items.length - 1];

  return {
    items,
    hasMore,
    nextCursor:
      hasMore && last
        ? {
            work_date: last.work_date,
            created_at: last.created_at,
            id: last.id,
          }
        : null,
  };
}

export async function getAttendanceRecords(
  userId: string,
): Promise<AttendanceRecord[]> {
  const page = await getAttendanceRecordsPage(userId, null, ATTENDANCE_PAGE_SIZE);
  return page.items;
}

export async function submitCheckIn(
  input: CheckInInput,
): Promise<AttendanceRecord> {
  const { data, error } = await supabase.rpc("clock_in_attendance", {
    p_latitude: input.latitude,
    p_longitude: input.longitude,
    p_accuracy: input.accuracy,
    p_auth_method: input.authMethod,
  });

  if (error) {
    throw new Error(
      `Gagal menyimpan check-in: ${getAttendanceErrorMessage(error.message, error.code)}`,
    );
  }

  if (!data) {
    throw new Error("Server tidak mengembalikan data presensi.");
  }

  return data as AttendanceRecord;
}

export async function clockOut(recordId: string): Promise<AttendanceRecord> {
  const { data, error } = await supabase.rpc("clock_out_attendance", {
    p_record_id: recordId,
  });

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
