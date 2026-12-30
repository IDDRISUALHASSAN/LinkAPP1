import { ArrowLeft, ShieldAlert } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";

export default function GroupAccessState({ title = "Group unavailable", message, onBack }) {
  return (
    <View style={styles.container}>
      <ShieldAlert color={ChatTokens.danger} size={34} strokeWidth={1.8} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message || "You no longer have access to this group."}</Text>
      <Pressable accessibilityRole="button" onPress={onBack} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <ArrowLeft color="#FFFFFF" size={18} />
        <Text style={styles.buttonText}>Back to Chats</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", backgroundColor: ChatTokens.background, flex: 1, justifyContent: "center", padding: 28 },
  title: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 20, fontWeight: "700", marginTop: 16 },
  message: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14, lineHeight: 20, marginTop: 8, maxWidth: 300, textAlign: "center" },
  button: { alignItems: "center", backgroundColor: ChatTokens.primary, borderRadius: ChatTokens.radiusControl, flexDirection: "row", gap: 8, marginTop: 24, minHeight: ChatTokens.minimumTouchTarget, paddingHorizontal: 18 },
  buttonText: { color: "#FFFFFF", fontFamily: Fonts?.sans, fontSize: 14, fontWeight: "700" },
  pressed: { backgroundColor: ChatTokens.primaryPressed },
});
