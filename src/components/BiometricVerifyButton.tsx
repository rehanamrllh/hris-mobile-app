import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useBiometricAuth, type BiometricType } from '@/hooks/useBiometricAuth';

type BiometricVerifyButtonProps = {
  onVerified: (biometricType: BiometricType) => void;
};

export function BiometricVerifyButton({ onVerified }: BiometricVerifyButtonProps) {
  const {
    biometricType,
    isAvailable,
    isChecking,
    isAuthenticating,
    errorMessage,
    authenticate,
  } = useBiometricAuth({ onVerified });

  const isDisabled = isChecking || isAuthenticating || !isAvailable;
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
        onPress={() => void authenticate()}
        style={({ pressed }) => [
          styles.button,
          pressed && styles.buttonPressed,
          isDisabled && styles.buttonDisabled,
        ]}
      >
        {isAuthenticating ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <ThemedText style={styles.buttonText}>{label}</ThemedText>
        )}
      </Pressable>

      {errorMessage && <ThemedText style={styles.error}>{errorMessage}</ThemedText>}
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
});
