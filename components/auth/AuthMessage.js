import { CircleAlert, CircleCheck, Info } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { AuthTokens } from "./authStyles";

const toneConfig = {
  error: { color: AuthTokens.error, Icon: CircleAlert },
  success: { color: AuthTokens.success, Icon: CircleCheck },
  info: { color: AuthTokens.muted, Icon: Info },
};

export default function AuthMessage({ message, tone = "error" }) {
  if (!message) return null;

  const config = toneConfig[tone] || toneConfig.error;
  const Icon = config.Icon;

  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole={tone === "error" ? "alert" : "text"}
      style={[styles.container, { borderColor: config.color }]}
    >
      <Icon color={config.color} size={18} strokeWidth={2.25} />
      <Text style={[styles.text, { color: config.color }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "flex-start",
    borderRadius: 6,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  text: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
  },
});
