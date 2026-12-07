import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type * as Location from 'expo-location';

import { useDeviceLocation } from '@/hooks/useDeviceLocation';

type LocationCardProps = {
  onLocationFetched: (location: Location.LocationObject | null) => void;
};

export function LocationCard({ onLocationFetched }: LocationCardProps) {
  const { location, errorMsg, isLoading, getCurrentLocation } = useDeviceLocation();

  const handleGetLocation = async () => {
    const fetchedLocation = await getCurrentLocation();

    onLocationFetched(fetchedLocation);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>
        Lokasi Kehadiran
      </Text>
      <Text style={styles.description}>
        Ambil koordinat perangkat Anda untuk mencatat lokasi kehadiran.
      </Text>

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
          <Text style={styles.buttonText}>Ambil Lokasi</Text>
        )}
      </Pressable>

      {errorMsg && <Text style={styles.error}>{errorMsg}</Text>}

      {location && (
        <View style={styles.coordinates}>
          <Text style={styles.coordinateText}>Latitude: {location.coords.latitude}</Text>
          <Text style={styles.coordinateText}>Longitude: {location.coords.longitude}</Text>
          <Text style={styles.coordinateText}>
            Akurasi: {location.coords.accuracy ?? 'Tidak diketahui'} m
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    elevation: 2,
  },
  title: {
    color: '#1F2937',
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
  },
  description: {
    color: '#6B7280',
    marginBottom: 4,
    fontSize: 13,
  },
  button: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#4F46E5',
    paddingHorizontal: 16,
  },
  buttonPressed: {
    backgroundColor: '#4338CA',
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
  coordinateText: {
    color: '#374151',
    fontSize: 14,
  },
  coordinates: {
    gap: 4,
  },
});
