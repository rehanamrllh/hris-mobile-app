import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type * as Location from 'expo-location';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useDeviceLocation } from '@/hooks/useDeviceLocation';

type LocationCardProps = {
  onLocationFetched: (location: Location.LocationObject) => void;
};

export function LocationCard({ onLocationFetched }: LocationCardProps) {
  const { location, errorMsg, isLoading, getCurrentLocation } = useDeviceLocation();

  const handleGetLocation = async () => {
    const fetchedLocation = await getCurrentLocation();

    if (fetchedLocation) {
      onLocationFetched(fetchedLocation);
    }
  };

  return (
    <ThemedView style={styles.card}>
      <ThemedText type="subtitle" style={styles.title}>
        Lokasi Kehadiran
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.description}>
        Ambil koordinat perangkat Anda untuk mencatat lokasi kehadiran.
      </ThemedText>

      <Pressable
        accessibilityRole="button"
        disabled={isLoading}
        onPress={handleGetLocation}
        style={({ pressed }) => [
          styles.button,
          pressed && styles.buttonPressed,
          isLoading && styles.buttonDisabled,
        ]}
      >
        {isLoading ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <ThemedText style={styles.buttonText}>Ambil Lokasi</ThemedText>
        )}
      </Pressable>

      {errorMsg && <ThemedText style={styles.error}>{errorMsg}</ThemedText>}

      {location && (
        <View style={styles.coordinates}>
          <ThemedText>Latitude: {location.coords.latitude}</ThemedText>
          <ThemedText>Longitude: {location.coords.longitude}</ThemedText>
          <ThemedText>
            Akurasi: {location.coords.accuracy ?? 'Tidak diketahui'} m
          </ThemedText>
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
  },
  description: {
    marginBottom: 4,
  },
  button: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#2563eb',
    paddingHorizontal: 16,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: '600',
  },
  error: {
    color: '#dc2626',
  },
  coordinates: {
    gap: 4,
  },
});
