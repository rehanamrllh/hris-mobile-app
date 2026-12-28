import {
  getQueuedLeaveRequests,
  removeQueuedLeaveRequest,
  isNetworkError,
  type QueuedLeaveRequest,
} from "@/lib/offlineStorage";
import { supabase } from "@/lib/supabase";
import type { Database } from "@/types/database";

export type LeaveRequest = Database["public"]["Tables"]["leave_requests"]["Row"];

export type LeaveRequestInput = Pick<
  LeaveRequest,
  "type" | "start_date" | "end_date" | "reason"
>;

export type LeaveCursor = {
  created_at: string;
  id: string;
};

export type LeaveRequestPage = {
  items: LeaveRequest[];
  nextCursor: LeaveCursor | null;
  hasMore: boolean;
};

const LEAVE_REQUEST_COLUMNS =
  "id, user_id, type, start_date, end_date, reason, status, created_at";
export const LEAVE_PAGE_SIZE = 20;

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

function toLeavePage(rows: LeaveRequest[], pageSize: number): LeaveRequestPage {
  const hasMore = rows.length > pageSize;
  const items = hasMore ? rows.slice(0, pageSize) : rows;
  const last = items[items.length - 1];

  return {
    items,
    hasMore,
    nextCursor:
      hasMore && last
        ? { created_at: last.created_at, id: last.id }
        : null,
  };
}

export async function getMyLeaveRequestsPage(
  cursor: LeaveCursor | null = null,
  pageSize: number = LEAVE_PAGE_SIZE,
): Promise<LeaveRequestPage> {
  const userId = await getCurrentUserId();
  let query = supabase
    .from("leave_requests")
    .select(LEAVE_REQUEST_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize + 1);

  if (cursor) {
    query = query.or(
      `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
    );
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Gagal memuat pengajuan cuti: ${error.message}`);
  }

  return toLeavePage((data ?? []) as LeaveRequest[], pageSize);
}

export async function getMyLeaveRequests(): Promise<LeaveRequest[]> {
  const page = await getMyLeaveRequestsPage(null, LEAVE_PAGE_SIZE);
  return page.items;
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

export async function getAllLeaveRequestsPage(
  cursor: LeaveCursor | null = null,
  pageSize: number = LEAVE_PAGE_SIZE,
): Promise<LeaveRequestPage> {
  await getCurrentUserId();
  let query = supabase
    .from("leave_requests")
    .select(LEAVE_REQUEST_COLUMNS)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize + 1);

  if (cursor) {
    query = query.or(
      `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
    );
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Gagal memuat semua pengajuan cuti: ${error.message}`);
  }

  return toLeavePage((data ?? []) as LeaveRequest[], pageSize);
}

export async function getAllLeaveRequests(): Promise<LeaveRequest[]> {
  const page = await getAllLeaveRequestsPage(null, LEAVE_PAGE_SIZE);
  return page.items;
}

export async function createLeaveRequest(
  input: LeaveRequestInput,
  clientId?: string,
): Promise<LeaveRequest> {
  const userId = await getCurrentUserId();
  const payload = clientId
    ? { ...input, id: clientId, user_id: userId }
    : { ...input, user_id: userId };

  const { data, error } = await supabase
    .from("leave_requests")
    .insert(payload)
    .select(LEAVE_REQUEST_COLUMNS)
    .single();

  if (error) {
    // Idempotent retry: if the same client-generated UUID already exists, return it.
    if (clientId && error.code === "23505") {
      const { data: existing, error: fetchError } = await supabase
        .from("leave_requests")
        .select(LEAVE_REQUEST_COLUMNS)
        .eq("id", clientId)
        .eq("user_id", userId)
        .maybeSingle();

      if (!fetchError && existing) {
        return existing as LeaveRequest;
      }
    }

    throw new Error(`Gagal membuat pengajuan cuti: ${error.message}`);
  }

  return data as LeaveRequest;
}

export async function flushQueuedLeaveRequests(userId: string): Promise<{
  sentCount: number;
  remaining: QueuedLeaveRequest[];
}> {
  const queue = await getQueuedLeaveRequests(userId);
  if (queue.length === 0) {
    return { sentCount: 0, remaining: [] };
  }

  let sentCount = 0;
  let remaining = queue;

  for (const item of [...queue].reverse()) {
    try {
      await createLeaveRequest(
        {
          type: item.type,
          start_date: item.start_date,
          end_date: item.end_date,
          reason: item.reason,
        },
        item.id,
      );
      remaining = await removeQueuedLeaveRequest(userId, item.id);
      sentCount += 1;
    } catch (error: unknown) {
      if (isNetworkError(error)) {
        break;
      }
      // Keep non-network failures in queue or stop so user sees them.
      break;
    }
  }

  return { sentCount, remaining };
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
