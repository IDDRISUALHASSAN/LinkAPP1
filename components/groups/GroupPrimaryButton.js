import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";

export default function GroupPrimaryButton({ label, onPress, disabled = false, loading = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [styles.button, (disabled || loading) && styles.disabled, pressed && styles.pressed]}
    >
      {loading ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.label}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: "center", backgroundColor: ChatTokens.primary, borderRadius: ChatTokens.radiusControl, justifyContent: "center", minHeight: ChatTokens.controlHeight, paddingHorizontal: 20 },
  label: { color: "#FFFFFF", fontFamily: Fonts?.sans, fontSize: 15, fontWeight: "700" },
  disabled: { backgroundColor: ChatTokens.disabled },
  pressed: { backgroundColor: ChatTokens.primaryPressed },
});
