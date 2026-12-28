import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type * as Location from "expo-location";

import { useDeviceLocation } from "@/hooks/useDeviceLocation";

type LocationCardProps = {
  onLocationFetched: (location: Location.LocationObject | null) => void;
};

export function LocationCard({ onLocationFetched }: LocationCardProps) {
  const {
    location,
    address,
    addressUnavailable,
    errorMsg,
    isLoading,
    getCurrentLocation,
  } = useDeviceLocation();

  const handleGetLocation = async () => {
    const fetchedLocation = await getCurrentLocation();

    onLocationFetched(fetchedLocation);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Lokasi Kehadiran</Text>
      <Text style={styles.description}>
        Ambil lokasi perangkat Anda untuk mencatat alamat kehadiran.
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
        <View style={styles.locationDetails}>
          {address ? (
            <>
              {address.formattedAddress ? (
                <Text style={styles.formattedAddress}>
                  {address.formattedAddress}
                </Text>
              ) : null}
              {address.streetLine ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Jalan</Text>
                  <Text style={styles.detailValue}>{address.streetLine}</Text>
                </View>
              ) : null}
              {address.district ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Kelurahan / Kec.</Text>
                  <Text style={styles.detailValue}>{address.district}</Text>
                </View>
              ) : null}
              {address.regencyOrCity ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Kabupaten / Kota</Text>
                  <Text style={styles.detailValue}>
                    {address.regencyOrCity}
                  </Text>
                </View>
              ) : null}
              {address.province ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Provinsi</Text>
                  <Text style={styles.detailValue}>{address.province}</Text>
                </View>
              ) : null}
              {address.postalCode ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Kode Pos</Text>
                  <Text style={styles.detailValue}>{address.postalCode}</Text>
                </View>
              ) : null}
              {address.country ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Negara</Text>
                  <Text style={styles.detailValue}>{address.country}</Text>
                </View>
              ) : null}
            </>
          ) : (
            <View style={styles.fallbackBox}>
              {addressUnavailable ? (
                <Text style={styles.fallbackNote}>
                  Nama jalan/wilayah tidak dapat dimuat saat ini.
                </Text>
              ) : null}
              <Text style={styles.detailValue}>
                Koordinat: {location.coords.latitude.toFixed(5)},{" "}
                {location.coords.longitude.toFixed(5)}
              </Text>
            </View>
          )}
          <Text style={styles.accuracyText}>
            Akurasi:{" "}
            {location.coords.accuracy !== null &&
            location.coords.accuracy !== undefined
              ? `±${Math.round(location.coords.accuracy)} m`
              : "Tidak diketahui"}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    elevation: 2,
  },
  title: {
    color: "#1F2937",
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
  },
  description: {
    color: "#6B7280",
    marginBottom: 4,
    fontSize: 13,
  },
  button: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "#4F46E5",
    paddingHorizontal: 16,
  },
  buttonPressed: {
    backgroundColor: "#4338CA",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#ffffff",
    fontWeight: "600",
  },
  error: {
    color: "#dc2626",
  },
  locationDetails: {
    gap: 6,
    backgroundColor: "#F9FAFB",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 12,
  },
  formattedAddress: {
    color: "#111827",
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    marginBottom: 4,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  detailLabel: {
    color: "#6B7280",
    fontSize: 13,
  },
  detailValue: {
    color: "#374151",
    fontSize: 13,
    fontWeight: "500",
    flex: 1,
    textAlign: "right",
  },
  fallbackBox: {
    gap: 4,
  },
  fallbackNote: {
    color: "#B45309",
    fontSize: 12,
  },
  accuracyText: {
    color: "#6B7280",
    fontSize: 12,
    marginTop: 4,
  },
});
