import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

export type LocalNotificationMessage = {
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

export type ScheduledAttendanceReminder = {
  id: string;
  type: "check-in" | "check-out";
  time: string;
};

const ANDROID_CHANNEL_ID = "default";

async function prepareNotifications(): Promise<void> {
  if (Platform.OS === "web") {
    throw new Error("Notifikasi lokal hanya tersedia di Android dan iOS.");
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: "Pengingat Absensi",
      importance: AndroidImportance.HIGH,
      sound: "default",
    });
  }

  const currentPermissions = await Notifications.getPermissionsAsync();
  const permissions = currentPermissions.granted
    ? currentPermissions
    : await Notifications.requestPermissionsAsync();

  if (!permissions.granted) {
    throw new Error("Izin notifikasi belum diberikan.");
  }
}

async function scheduleNotification(
  message: LocalNotificationMessage,
  trigger: Notifications.NotificationTriggerInput,
  type: string,
): Promise<string> {
  try {
    await prepareNotifications();
    return await Notifications.scheduleNotificationAsync({
      content: {
        title: message.title,
        body: message.body,
        sound: "default",
        data: message.data,
      },
      trigger,
    });
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Gagal menjadwalkan notifikasi ${type}: ${reason}`);
  }
}

export function scheduleImmediateNotification(
  message: LocalNotificationMessage,
): Promise<string> {
  return scheduleNotification(message, null, "instan");
}

export function scheduleDelayedNotification(
  message: LocalNotificationMessage,
  delayInSeconds: number,
): Promise<string> {
  if (!Number.isFinite(delayInSeconds) || delayInSeconds < 1) {
    throw new Error("Jeda notifikasi harus berupa angka minimal 1 detik.");
  }

  return scheduleNotification(
    message,
    {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: delayInSeconds,
      channelId: ANDROID_CHANNEL_ID,
    },
    "tertunda",
  );
}

export function scheduleDailyNotification(
  message: LocalNotificationMessage,
  hour: number,
  minute: number,
): Promise<string> {
  if (
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59
  ) {
    throw new Error("Waktu pengingat harian harus menggunakan jam 0-23 dan menit 0-59.");
  }

  return scheduleNotification(
    message,
    {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: ANDROID_CHANNEL_ID,
    },
    "harian",
  );
}

export async function getScheduledAttendanceReminders(): Promise<
  ScheduledAttendanceReminder[]
> {
  try {
    const notifications =
      await Notifications.getAllScheduledNotificationsAsync();

    return notifications.flatMap((notification) => {
      const type = notification.content.data?.attendanceReminderType;
      const time = notification.content.data?.attendanceReminderTime;

      if (
        (type !== "check-in" && type !== "check-out") ||
        typeof time !== "string"
      ) {
        return [];
      }

      return [{ id: notification.identifier, type, time }];
    });
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Gagal memuat pengingat absensi: ${reason}`);
  }
}

export async function cancelScheduledNotification(
  notificationId: string,
): Promise<void> {
  if (!notificationId.trim()) {
    throw new Error("ID notifikasi wajib diisi.");
  }

  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Gagal membatalkan notifikasi ${notificationId}: ${reason}`,
    );
  }
}
