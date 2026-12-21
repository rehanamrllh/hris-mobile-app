import { Stack } from "expo-router";

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: "#1E1B4B" },
        headerTintColor: "#FFFFFF",
        headerTitleStyle: { fontWeight: "700" },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="employee/[id]" options={{ title: "Detail Pegawai" }} />
      <Stack.Screen name="leave" options={{ title: "Pengajuan Cuti" }} />
      <Stack.Screen name="push" options={{ title: "Uji Remote Push" }} />
    </Stack>
  );
}
