import { useCallback, useState } from 'react';
import * as Location from 'expo-location';

export function useDeviceLocation() {
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const getCurrentLocation = useCallback(async (): Promise<Location.LocationObject | null> => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const permissionResponse: Location.LocationPermissionResponse =
        await Location.requestForegroundPermissionsAsync();

      if (permissionResponse.status !== 'granted') {
        setLocation(null);
        setErrorMsg('Izin akses lokasi diperlukan untuk mengambil lokasi Anda.');
        return null;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLocation(currentLocation);
      return currentLocation;
    } catch {
      setLocation(null);
      setErrorMsg('Lokasi tidak dapat diambil. Pastikan GPS perangkat aktif lalu coba lagi.');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { location, errorMsg, isLoading, getCurrentLocation };
}
