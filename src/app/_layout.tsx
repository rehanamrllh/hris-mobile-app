import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  useRouter,
  useSegments,
} from "expo-router";
import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef } from "react";
import { ActivityIndicator, Platform, useColorScheme, View } from "react-native";

import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { registerLocalNotificationHandler } from "@/lib/notificationHandler";
import { registerAndSavePushToken } from "@/lib/pushTokenRegistration";

SplashScreen.preventAutoHideAsync();
if (Platform.OS !== "web") {
  registerLocalNotificationHandler();
}

const NOTIFICATION_ROUTES = {
  leave_request: "/(app)/leave",
  leave_approved: "/(app)/leave",
} as const;

type NotificationRoute =
  (typeof NOTIFICATION_ROUTES)[keyof typeof NOTIFICATION_ROUTES];

function getNotificationRoute(data: unknown): NotificationRoute | null {
  if (
    typeof data !== "object" ||
    data === null ||
    Array.isArray(data) ||
    !("type" in data) ||
    (data.type !== "leave_request" && data.type !== "leave_approved")
  ) {
    return null;
  }

  return NOTIFICATION_ROUTES[data.type];
}

function RootNavigator() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const segments = useSegments() as readonly string[];
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const pendingNotificationRoute = useRef<NotificationRoute | null>(null);
  const handledNotificationIds = useRef(new Set<string>());
  const authState = useRef({ session, loading });

  useEffect(() => {
    authState.current = { session, loading };
  }, [session, loading]);

  useEffect(() => {
    if (!userId || (Platform.OS !== "ios" && Platform.OS !== "android")) return;

    let isActive = true;
    void registerAndSavePushToken().catch((error: unknown) => {
      if (isActive) {
        console.error("Gagal mendaftarkan push notification:", error);
      }
    });

    return () => {
      isActive = false;
    };
  }, [userId]);

  useEffect(() => {
    if (Platform.OS === "web") return;

    const navigateToNotification = (
      notificationId: string,
      data: unknown,
    ) => {
      const route = getNotificationRoute(data);
      if (!route || handledNotificationIds.current.has(notificationId)) return;

      handledNotificationIds.current.add(notificationId);
      if (authState.current.loading || !authState.current.session) {
        pendingNotificationRoute.current = route;
        return;
      }

      router.push(route as never);
    };

    let isActive = true;
    const receivedSubscription = Notifications.addNotificationReceivedListener(
      (notification) => {
        navigateToNotification(
          notification.request.identifier,
          notification.request.content.data,
        );
      },
    );
    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener((response) => {
        navigateToNotification(
          response.notification.request.identifier,
          response.notification.request.content.data,
        );
      });

    void Notifications.getLastNotificationResponseAsync().then(
      (response) => {
        if (!isActive || !response) return;
        navigateToNotification(
          response.notification.request.identifier,
          response.notification.request.content.data,
        );
      },
      (error: unknown) => {
        console.error("Gagal memeriksa respons notifikasi terakhir:", error);
      },
    );

    return () => {
      isActive = false;
      receivedSubscription.remove();
      responseSubscription.remove();
    };
  }, [router]);

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === "(auth)";
    const inProtectedGroup = segments[0] === "(app)";

    if (session && pendingNotificationRoute.current) {
      const route = pendingNotificationRoute.current;
      pendingNotificationRoute.current = null;
      router.replace(route as never);
    } else if (!session && inProtectedGroup) {
      router.replace("/(auth)/sign-in" as never);
    } else if (session && inAuthGroup) {
      router.replace("/(app)" as never);
    } else if (session && segments.length === 0) {
      router.replace("/(app)" as never);
    } else if (!session && segments.length === 0) {
      router.replace("/(auth)/sign-in" as never);
    }
  }, [loading, session, segments, router]);

  useEffect(() => {
    if (!loading) {
      void SplashScreen.hideAsync();
    }
  }, [loading]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(app)" />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}
