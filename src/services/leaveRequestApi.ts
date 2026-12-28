import { supabase } from "@/lib/supabase";
import type { Database } from "@/types/database";

export type LeaveRequest = Database["public"]["Tables"]["leave_requests"]["Row"];

export type LeaveRequestInput = Pick<
  LeaveRequest,
  "type" | "start_date" | "end_date" | "reason"
>;

const LEAVE_REQUEST_COLUMNS =
  "id, user_id, type, start_date, end_date, reason, status, created_at";

async function getCurrentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();

  if (error) {
    throw new Error(`Gagal memverifikasi akun: ${error.message}`);
  }
  if (!data.user) {
    throw new Error("Sesi login tidak ditemukan. Silakan masuk kembali.");
  }

  return data.user.id;
}

export async function getMyLeaveRequests(): Promise<LeaveRequest[]> {
  const userId = await getCurrentUserId();
  const { data, error } = await supabase
    .from("leave_requests")
    .select(LEAVE_REQUEST_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Gagal memuat pengajuan cuti: ${error.message}`);
  }

  return data as LeaveRequest[];
}

export async function getMyPendingLeaveRequestCount(): Promise<number> {
  const userId = await getCurrentUserId();
  const { count, error } = await supabase
    .from("leave_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("status", "Pending");

  if (error) {
    throw new Error(
      `Gagal menghitung pengajuan cuti menunggu: ${error.message}`,
    );
  }

  return count ?? 0;
}

export async function getAllLeaveRequests(): Promise<LeaveRequest[]> {
  await getCurrentUserId();
  const { data, error } = await supabase
    .from("leave_requests")
    .select(LEAVE_REQUEST_COLUMNS)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Gagal memuat semua pengajuan cuti: ${error.message}`);
  }

  return data as LeaveRequest[];
}

export async function createLeaveRequest(
  input: LeaveRequestInput,
): Promise<LeaveRequest> {
  const userId = await getCurrentUserId();
  const { data, error } = await supabase
    .from("leave_requests")
    .insert({ ...input, user_id: userId })
    .select(LEAVE_REQUEST_COLUMNS)
    .single();

  if (error) {
    throw new Error(`Gagal membuat pengajuan cuti: ${error.message}`);
  }

  return data as LeaveRequest;
}

export async function updateLeaveRequest(
  id: string,
  input: LeaveRequestInput,
): Promise<LeaveRequest> {
  const userId = await getCurrentUserId();
  const { data, error } = await supabase
    .from("leave_requests")
    .update(input)
    .eq("id", id)
    .eq("user_id", userId)
    .eq("status", "Pending")
    .select(LEAVE_REQUEST_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal mengubah pengajuan cuti: ${error.message}`);
  }
  if (!data) {
    throw new Error(
      "Pengajuan tidak ditemukan, bukan milik akun ini, atau sudah diproses.",
    );
  }

  return data as LeaveRequest;
}

export async function acceptLeaveRequest(id: string): Promise<void> {
  const { data, error } = await supabase.rpc("accept_leave_request", {
    p_request_id: id,
  });

  if (error) {
    throw new Error(`Gagal menerima pengajuan cuti: ${error.message}`);
  }
  if (!data) {
    throw new Error("Pengajuan tidak ditemukan atau sudah diproses.");
  }
}

export async function updatePendingLeaveRequest(
  id: string,
  input: LeaveRequestInput,
): Promise<void> {
  const { data, error } = await supabase.rpc(
    "update_pending_leave_request",
    {
      p_request_id: id,
      p_type: input.type,
      p_start_date: input.start_date,
      p_end_date: input.end_date,
      p_reason: input.reason,
    },
  );

  if (error) {
    throw new Error(`Gagal mengubah pengajuan cuti: ${error.message}`);
  }
  if (!data) {
    throw new Error("Pengajuan tidak ditemukan atau sudah tidak berstatus Pending.");
  }
}

export async function deleteLeaveRequest(id: string): Promise<void> {
  const userId = await getCurrentUserId();
  const { data, error } = await supabase
    .from("leave_requests")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .eq("status", "Pending")
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal menghapus pengajuan cuti: ${error.message}`);
  }
  if (!data) {
    throw new Error(
      "Pengajuan tidak ditemukan, bukan milik akun ini, atau sudah diproses.",
    );
  }
}
