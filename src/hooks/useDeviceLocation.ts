import { useCallback, useState } from "react";
import * as Location from "expo-location";

export interface LocationAddressDetails {
  streetLine: string | null;
  district: string | null;
  regencyOrCity: string | null;
  province: string | null;
  postalCode: string | null;
  country: string | null;
  formattedAddress: string;
}

function cleanPart(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function dedupeParts(parts: (string | null)[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of parts) {
    if (!part) continue;
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(part);
  }

  return result;
}

export function formatLocationAddress(
  place: Location.LocationGeocodedAddress,
): LocationAddressDetails {
  const street = cleanPart(place.street);
  const streetNumber = cleanPart(place.streetNumber);
  const placeName = cleanPart(place.name);
  const streetLine = street
    ? [street, streetNumber && !street.includes(streetNumber) ? streetNumber : null]
        .filter(Boolean)
        .join(" No. ")
    : placeName;

  const district = cleanPart(place.district);
  const subregion = cleanPart(place.subregion);
  const city = cleanPart(place.city);
  const regencyOrCity = dedupeParts([city, subregion]).join(", ") || null;
  const province = cleanPart(place.region);
  const postalCode = cleanPart(place.postalCode);
  const country = cleanPart(place.country);

  const formattedAddress =
    cleanPart(place.formattedAddress) ??
    dedupeParts([
      streetLine,
      district,
      regencyOrCity,
      province,
      postalCode,
      country,
    ]).join(", ");

  return {
    streetLine,
    district,
    regencyOrCity,
    province,
    postalCode,
    country,
    formattedAddress,
  };
}

export function useDeviceLocation() {
  const [location, setLocation] = useState<Location.LocationObject | null>(
    null,
  );
  const [address, setAddress] = useState<LocationAddressDetails | null>(null);
  const [addressUnavailable, setAddressUnavailable] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const getCurrentLocation = useCallback(
    async (): Promise<Location.LocationObject | null> => {
      setIsLoading(true);
      setErrorMsg(null);
      setAddressUnavailable(false);

      try {
        const permissionResponse: Location.LocationPermissionResponse =
          await Location.requestForegroundPermissionsAsync();

        if (permissionResponse.status !== "granted") {
          setLocation(null);
          setAddress(null);
          setErrorMsg(
            "Izin akses lokasi diperlukan untuk mengambil lokasi Anda.",
          );
          return null;
        }

        const currentLocation = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        setLocation(currentLocation);

        try {
          const geocoded = await Location.reverseGeocodeAsync({
            latitude: currentLocation.coords.latitude,
            longitude: currentLocation.coords.longitude,
          });
          if (geocoded.length > 0) {
            setAddress(formatLocationAddress(geocoded[0]));
            setAddressUnavailable(false);
          } else {
            setAddress(null);
            setAddressUnavailable(true);
          }
        } catch {
          setAddress(null);
          setAddressUnavailable(true);
        }

        return currentLocation;
      } catch {
        setLocation(null);
        setAddress(null);
        setAddressUnavailable(false);
        setErrorMsg(
          "Lokasi tidak dapat diambil. Pastikan GPS perangkat aktif lalu coba lagi.",
        );
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  return {
    location,
    address,
    addressUnavailable,
    errorMsg,
    isLoading,
    getCurrentLocation,
  };
}
