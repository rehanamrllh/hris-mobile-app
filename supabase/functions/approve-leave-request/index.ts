import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Konfigurasi Supabase Edge Function belum lengkap.");
    return jsonResponse({ error: "Layanan persetujuan belum dikonfigurasi." }, 500);
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Autentikasi diperlukan." }, 401);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ error: "Sesi login tidak valid." }, 401);
  }

  const role =
    typeof user.app_metadata?.access_role === "string"
      ? user.app_metadata.access_role.trim().toLowerCase()
      : "";
  if (!["manager", "director", "admin"].includes(role)) {
    return jsonResponse(
      { error: "Hanya Manager ke atas yang dapat menerima pengajuan cuti." },
      403,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Body permintaan tidak valid." }, 400);
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("requestId" in body) ||
    !isUuid(body.requestId)
  ) {
    return jsonResponse({ error: "ID pengajuan cuti tidak valid." }, 400);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: leaveRequest, error: requestError } = await adminClient
    .from("leave_requests")
    .select("id, user_id, type, status")
    .eq("id", body.requestId)
    .maybeSingle();

  if (requestError) {
    console.error("Gagal memuat pengajuan cuti untuk persetujuan:", requestError);
    return jsonResponse(
      {
        error: "Gagal memuat pengajuan cuti.",
        details: requestError.message,
      },
      500,
    );
  }
  if (!leaveRequest) {
    return jsonResponse({ error: "Pengajuan cuti tidak ditemukan." }, 404);
  }
  if (leaveRequest.status !== "Pending") {
    return jsonResponse(
      { error: "Pengajuan cuti sudah diproses." },
      409,
    );
  }

  const { error: approvalError } = await userClient.rpc(
    "accept_leave_request",
    { p_request_id: leaveRequest.id },
  );
  if (approvalError) {
    return jsonResponse({ error: approvalError.message }, 400);
  }

  try {
    const { data: applicantResult, error: applicantError } =
      await adminClient.auth.admin.getUserById(leaveRequest.user_id);

    if (applicantError || !applicantResult.user) {
      throw new Error("Tidak dapat memverifikasi role pemohon.");
    }

    const applicantRole =
      typeof applicantResult.user.app_metadata?.access_role === "string"
        ? applicantResult.user.app_metadata.access_role.trim().toLowerCase()
        : "";
    if (["manager", "director", "admin"].includes(applicantRole)) {
      return jsonResponse({
        approved: true,
        notificationSent: false,
        skipped: true,
        message: "Notifikasi hanya dikirim kepada Employee dan Supervisor.",
      });
    }

    const { data: tokenRows, error: tokenError } = await adminClient
      .from("expo_push_tokens")
      .select("token")
      .eq("user_id", leaveRequest.user_id);

    if (tokenError) {
      throw new Error("Tidak dapat memuat perangkat pemohon.");
    }
    if (!tokenRows?.length) {
      return jsonResponse({
        approved: true,
        notificationSent: false,
        message: "Pemohon belum mendaftarkan perangkat untuk push notification.",
      });
    }

    const pushResponse = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        tokenRows.map(({ token }) => ({
          to: token,
          sound: "default",
          title: "Pengajuan cuti disetujui",
          body: `Pengajuan ${leaveRequest.type} Anda telah disetujui.`,
          data: {
            type: "leave_approved",
            requestId: leaveRequest.id,
          },
        })),
      ),
    });

    const pushResult: unknown = await pushResponse.json();
    if (!pushResponse.ok || typeof pushResult !== "object" || pushResult === null) {
      throw new Error("Layanan Expo Push tidak menerima notifikasi.");
    }

    const tickets =
      "data" in pushResult && Array.isArray(pushResult.data)
        ? pushResult.data
        : [];
    const acceptedTickets = tickets.filter(
      (ticket) =>
        typeof ticket === "object" &&
        ticket !== null &&
        "status" in ticket &&
        ticket.status === "ok",
    );

    if (acceptedTickets.length === 0) {
      throw new Error("Expo Push gagal menerima notifikasi untuk perangkat pemohon.");
    }
    if (acceptedTickets.length < tokenRows.length) {
      return jsonResponse({
        approved: true,
        notificationSent: true,
        message: "Push terkirim ke sebagian perangkat pemohon.",
      });
    }

    return jsonResponse({ approved: true, notificationSent: true });
  } catch (error: unknown) {
    console.error("Gagal mengirim push persetujuan cuti:", error);
    return jsonResponse({
      approved: true,
      notificationSent: false,
      message: "Cuti disetujui, tetapi push notification gagal dikirim.",
    });
  }
});
