import { supabase } from "@/lib/supabase";

export type LeaveApprovalNotificationResult = {
  notificationSent: boolean;
  skipped?: boolean;
  message?: string;
};

export async function approveLeaveRequestAndNotify(
  requestId: string,
): Promise<LeaveApprovalNotificationResult> {
  const { data, error } = await supabase.functions.invoke(
    "approve-leave-request",
    { body: { requestId } },
  );

  if (error) {
    throw new Error(`Gagal menyetujui pengajuan cuti: ${error.message}`);
  }
  if (
    typeof data !== "object" ||
    data === null ||
    data.approved !== true ||
    typeof data.notificationSent !== "boolean"
  ) {
    throw new Error("Server mengembalikan respons persetujuan yang tidak valid.");
  }

  return {
    notificationSent: data.notificationSent,
    skipped: data.skipped === true,
    message: typeof data.message === "string" ? data.message : undefined,
  };
}
