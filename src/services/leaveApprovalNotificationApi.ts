import { FunctionsHttpError } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";

export type LeaveApprovalNotificationResult = {
  notificationSent: boolean;
  skipped?: boolean;
  message?: string;
};

async function getFunctionErrorDetails(error: unknown): Promise<string> {
  if (!(error instanceof FunctionsHttpError)) {
    return error instanceof Error ? error.message : String(error);
  }

  const response = error.context as Response;
  const status = `HTTP ${response.status}`;
  let responseText: string;

  try {
    responseText = await response.clone().text();
  } catch (readError: unknown) {
    const reason =
      readError instanceof Error ? readError.message : String(readError);
    return `${status}: ${error.message}; gagal membaca detail respons: ${reason}`;
  }

  if (!responseText.trim()) {
    return `${status}: ${error.message}`;
  }

  try {
    const body: unknown = JSON.parse(responseText);
    if (
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
    ) {
      const details =
        "details" in body && typeof body.details === "string"
          ? ` (${body.details})`
          : "";
      return `${status}: ${body.error}${details}`;
    }
  } catch {
    return `${status}: ${responseText}`;
  }

  return `${status}: ${responseText}`;
}

export async function approveLeaveRequestAndNotify(
  requestId: string,
): Promise<LeaveApprovalNotificationResult> {
  const { data, error } = await supabase.functions.invoke(
    "approve-leave-request",
    { body: { requestId } },
  );

  if (error) {
    const details = await getFunctionErrorDetails(error);
    throw new Error(`Gagal menyetujui pengajuan cuti: ${details}`);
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
