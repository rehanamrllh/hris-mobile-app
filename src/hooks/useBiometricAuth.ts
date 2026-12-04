import { useCallback, useEffect, useState } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';

export type BiometricType = 'Face ID' | 'Fingerprint';

type UseBiometricAuthOptions = {
  onVerified: (biometricType: BiometricType) => void;
};

export function useBiometricAuth({ onVerified }: UseBiometricAuthOptions) {
  const [biometricType, setBiometricType] = useState<BiometricType | null>(null);
  const [isAvailable, setIsAvailable] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const checkBiometricAvailability = async () => {
      try {
        const [hasHardware, isEnrolled, supportedTypes] = await Promise.all([
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
          LocalAuthentication.supportedAuthenticationTypesAsync(),
        ]);

        if (!isMounted) {
          return;
        }

        const detectedType = supportedTypes.includes(
          LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
        )
          ? 'Face ID'
          : supportedTypes.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
            ? 'Fingerprint'
            : null;

        setBiometricType(detectedType);

        if (!hasHardware) {
          setErrorMessage('Perangkat ini tidak mendukung autentikasi biometrik.');
        } else if (!isEnrolled) {
          setErrorMessage('Daftarkan biometrik terlebih dahulu di pengaturan perangkat.');
        } else if (!detectedType) {
          setErrorMessage('Sensor Face ID atau fingerprint tidak tersedia di perangkat ini.');
        } else {
          setIsAvailable(true);
          setErrorMessage(null);
        }
      } catch {
        if (isMounted) {
          setErrorMessage('Status biometrik tidak dapat diperiksa. Coba lagi.');
        }
      } finally {
        if (isMounted) {
          setIsChecking(false);
        }
      }
    };

    void checkBiometricAvailability();

    return () => {
      isMounted = false;
    };
  }, []);

  const authenticate = useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);
    setIsVerified(false);

    if (!isAvailable || !biometricType) {
      setErrorMessage('Autentikasi biometrik tidak tersedia atau belum didaftarkan.');
      return false;
    }

    setIsAuthenticating(true);

    let result: LocalAuthentication.LocalAuthenticationResult;
    try {
      result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Verifikasi ' + biometricType + ' untuk Absensi HRIS',
        cancelLabel: 'Batal',
        fallbackLabel: 'Gunakan PIN Perangkat',
      });
    } catch {
      setErrorMessage('Autentikasi biometrik gagal dijalankan. Coba lagi.');
      setIsAuthenticating(false);
      return false;
    }

    setIsAuthenticating(false);

    if (result.success === true) {
      setIsVerified(true);
      setErrorMessage(null);
      onVerified(biometricType);
      return true;
    }

    setIsVerified(false);
    setErrorMessage(
      result.error === 'user_cancel'
        ? 'Verifikasi biometrik dibatalkan.'
        : 'Verifikasi biometrik gagal. Silakan coba lagi.',
    );
    return false;
  }, [biometricType, isAvailable, onVerified]);

  return {
    biometricType,
    isAvailable,
    isChecking,
    isAuthenticating,
    isVerified,
    errorMessage,
    authenticate,
  };
}
