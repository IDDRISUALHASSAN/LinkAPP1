import { Check } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";

export default function GroupChoiceRow({ label, description, selected, onPress }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => [styles.row, selected && styles.selected, pressed && styles.pressed]}>
      <View style={styles.copy}><Text style={styles.label}>{label}</Text>{description ? <Text style={styles.description}>{description}</Text> : null}</View>
      {selected ? <Check color={ChatTokens.primary} size={22} strokeWidth={2.5} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "center", borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", minHeight: 64, paddingHorizontal: 16 },
  selected: { backgroundColor: ChatTokens.outgoingSurface },
  pressed: { opacity: 0.7 },
  copy: { flex: 1, marginRight: 12 },
  label: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 16, fontWeight: "700" },
  description: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, marginTop: 4 },
});
