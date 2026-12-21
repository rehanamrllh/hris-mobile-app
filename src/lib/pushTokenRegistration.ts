import { Platform } from "react-native";

import { registerForPushNotificationsAsync } from "@/lib/notificationService";
import { supabase } from "@/lib/supabase";

export async function registerAndSavePushToken(): Promise<void> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") {
    throw new Error("Push notification hanya tersedia di Android dan iOS.");
  }

  const token = await registerForPushNotificationsAsync();
  const { error } = await supabase.rpc("register_expo_push_token", {
    p_token: token,
    p_platform: Platform.OS,
  });

  if (error) {
    throw new Error(`Gagal menyimpan Expo push token: ${error.message}`);
  }
}
