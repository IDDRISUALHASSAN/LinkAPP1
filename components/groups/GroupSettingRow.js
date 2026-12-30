import { ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";

export default function GroupSettingRow({ label, value, onPress, destructive = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={[styles.label, destructive && styles.destructive]}>{label}</Text>
      <View style={styles.trailing}>
        {value ? <Text numberOfLines={1} style={[styles.value, destructive && styles.destructive]}>{value}</Text> : null}
        {onPress ? <ChevronRight color={ChatTokens.muted} size={19} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    borderBottomColor: ChatTokens.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    minHeight: 60,
    paddingHorizontal: 16,
  },
  trailing: { alignItems: "center", flexDirection: "row", flex: 1, justifyContent: "flex-end", marginLeft: 16 },
  label: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 15, fontWeight: "600" },
  value: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, maxWidth: "65%", textAlign: "right" },
  destructive: { color: ChatTokens.danger },
  pressed: { backgroundColor: "#F3F7F4" },
});
