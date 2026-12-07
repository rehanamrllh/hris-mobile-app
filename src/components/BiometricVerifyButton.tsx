import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useBiometricAuth, type BiometricType } from '@/hooks/useBiometricAuth';

type BiometricVerifyButtonProps = {
  onVerified: (biometricType: BiometricType) => void;
  onVerificationReset: () => void;
};

export function BiometricVerifyButton({
  onVerified,
  onVerificationReset,
}: BiometricVerifyButtonProps) {
  const {
    biometricType,
    isAvailable,
    isChecking,
    isAuthenticating,
    errorMessage,
    authenticate,
  } = useBiometricAuth({ onVerified });

  const isDisabled = isChecking || isAuthenticating || !isAvailable;
  const handleAuthenticate = async () => {
    onVerificationReset();
    await authenticate();
  };
  const label = isChecking
    ? 'Memeriksa biometrik...'
    : isAuthenticating
      ? 'Memverifikasi...'
      : biometricType
        ? `Verifikasi dengan ${biometricType}`
        : 'Biometrik tidak tersedia';

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isDisabled }}
        disabled={isDisabled}
        onPress={() => void handleAuthenticate()}
        style={({ pressed }) => [
          styles.button,
          pressed && styles.buttonPressed,
          isDisabled && styles.buttonDisabled,
        ]}
      >
        {isAuthenticating ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.buttonText}>{label}</Text>
        )}
      </Pressable>

      {errorMessage && <Text style={styles.error}>{errorMessage}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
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
});
