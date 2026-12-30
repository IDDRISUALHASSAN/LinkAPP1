import { Check, ChevronRight } from "lucide-react-native";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";
import { formatGroupRole } from "../../services/groupFormatters";
import GroupAvatar from "./GroupAvatar";

export default function GroupMemberRow({
  member,
  selected = false,
  showChevron = false,
  onPress,
  rightLabel,
}) {
  const user = member?.user || member;
  const name = user?.name || user?.username || "LinkApp user";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, selected && styles.selected, pressed && styles.pressed]}
    >
      <GroupAvatar uri={user?.profilePic} size={48} />
      <View style={styles.copy}>
        <Text numberOfLines={1} style={styles.name}>{name}</Text>
        <Text numberOfLines={1} style={styles.meta}>
          {rightLabel || formatGroupRole(member?.role)}
        </Text>
      </View>
      {selected ? <Check color={ChatTokens.primary} size={21} strokeWidth={2.6} /> : null}
      {showChevron ? <ChevronRight color={ChatTokens.muted} size={20} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    borderBottomColor: ChatTokens.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  selected: { backgroundColor: ChatTokens.outgoingSurface },
  pressed: { opacity: 0.65 },
  copy: { flex: 1, marginLeft: 12, minWidth: 0 },
  name: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 16, fontWeight: "700" },
  meta: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, marginTop: 3 },
});
