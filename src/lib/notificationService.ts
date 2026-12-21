import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

const ANDROID_CHANNEL_ID = "default";

function getExpoProjectId(): string {
  const projectId = [
    Constants.easConfig?.projectId,
    Constants.expoConfig?.extra?.eas?.projectId,
  ].find(
    (candidate): candidate is string =>
      typeof candidate === "string" && candidate.trim().length > 0,
  );

  if (!projectId) {
    throw new Error(
      "EAS project ID belum dikonfigurasi. Tambahkan expo.extra.eas.projectId pada konfigurasi Expo.",
    );
  }

  return projectId.trim();
}

export async function registerForPushNotificationsAsync(): Promise<string> {
  if (Platform.OS === "web") {
    throw new Error("Pendaftaran push notification hanya tersedia di Android dan iOS.");
  }

  if (!Device.isDevice) {
    throw new Error(
      "Expo push token hanya dapat didaftarkan pada perangkat fisik yang didukung, bukan simulator atau emulator.",
    );
  }

  const projectId = getExpoProjectId();

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: "Pengingat Absensi",
        importance: AndroidImportance.HIGH,
        sound: "default",
      });
    }

    let permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted) {
      permissions = await Notifications.requestPermissionsAsync();
    }

    if (!permissions.granted) {
      throw new Error("Izin notifikasi belum diberikan pada perangkat.");
    }

    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!token.data) {
      throw new Error("Expo tidak mengembalikan push token.");
    }

    return token.data;
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Gagal mendaftarkan Expo push token: ${reason}`);
  }
}
