import * as Notifications from "expo-notifications";

let isNotificationHandlerRegistered = false;

export function registerLocalNotificationHandler(): void {
  if (isNotificationHandlerRegistered) {
    return;
  }

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  isNotificationHandlerRegistered = true;
}
