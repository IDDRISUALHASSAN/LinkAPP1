import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { AuthTokens } from "./authStyles";

export default function AuthButton({
  label,
  busyLabel,
  loading = false,
  disabled = false,
  onPress,
  style,
}) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" size="small" />
      ) : null}
      <Text style={styles.text}>{loading ? busyLabel || label : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    backgroundColor: AuthTokens.primary,
    borderRadius: AuthTokens.radiusButton,
    flexDirection: "row",
    gap: 10,
    height: AuthTokens.controlHeight,
    justifyContent: "center",
    minHeight: AuthTokens.minimumTouchTarget,
    width: "100%",
  },
  pressed: {
    backgroundColor: AuthTokens.primaryPressed,
  },
  disabled: {
    backgroundColor: AuthTokens.disabled,
  },
  text: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
});
