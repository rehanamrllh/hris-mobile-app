import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const { data, error } = await supabaseAdmin.auth.admin.updateUserById(
  "b309b1d0-7ff0-4f0e-a50c-bf95107c4ee1",
  { app_metadata: { access_role: "manager" } },
);

if (error) throw error;
console.log("Role berhasil diubah:", data.user.id);