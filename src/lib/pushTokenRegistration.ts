import { Platform } from "react-native";

import { registerForPushNotificationsAsync } from "@/lib/notificationService";
import { secureStorage } from "@/lib/secureStorage";
import { supabase } from "@/lib/supabase";

const REGISTERED_TOKEN_KEY = "hris_expo_push_token";
const PENDING_UNREGISTER_KEY = "hris_pending_unregister_push_token";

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

  await secureStorage.setItem(REGISTERED_TOKEN_KEY, token);
  const pendingToken = await secureStorage.getItem(PENDING_UNREGISTER_KEY);
  if (pendingToken === token) {
    await secureStorage.removeItem(PENDING_UNREGISTER_KEY);
  }
}

export async function unregisterCurrentPushToken(): Promise<void> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") {
    return;
  }

  const token = await secureStorage.getItem(REGISTERED_TOKEN_KEY);
  if (!token) {
    return;
  }

  try {
    const { error } = await supabase.rpc("unregister_expo_push_token", {
      p_token: token,
    });

    if (error) {
      await secureStorage.setItem(PENDING_UNREGISTER_KEY, token);
      return;
    }

    await secureStorage.removeItem(REGISTERED_TOKEN_KEY);
    await secureStorage.removeItem(PENDING_UNREGISTER_KEY);
  } catch {
    // Queue token deletion to retry when connectivity returns.
    await secureStorage.setItem(PENDING_UNREGISTER_KEY, token);
  }
}

export async function flushPendingPushTokenUnregister(): Promise<void> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") {
    return;
  }

  const pendingToken = await secureStorage.getItem(PENDING_UNREGISTER_KEY);
  if (!pendingToken) {
    return;
  }

  try {
    const { error } = await supabase.rpc("unregister_expo_push_token", {
      p_token: pendingToken,
    });

    if (!error) {
      await secureStorage.removeItem(PENDING_UNREGISTER_KEY);
      const currentToken = await secureStorage.getItem(REGISTERED_TOKEN_KEY);
      if (currentToken === pendingToken) {
        await secureStorage.removeItem(REGISTERED_TOKEN_KEY);
      }
    }
  } catch {
    // Retry on next authenticated session.
  }
}
