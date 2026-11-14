import { ChevronRight } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

export default function SettingsRow({
  icon: Icon,
  iconColor = "#05a31dff",
  label,
  value,
  onPress,
  destructive,
  disabled,
  loading,
  isDark,
  right,
  showChevron = true,
}) {
  return (
    <Pressable
      onPress={disabled || loading ? undefined : onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: isDark ? "#333" : "#f0f0f0", opacity: disabled ? 0.5 : 1 },
        pressed && onPress ? { backgroundColor: isDark ? "#2a2a2a" : "#f7f7f7" } : null,
      ]}
      accessibilityRole={onPress ? "button" : undefined}
    >
      <View style={styles.left}>
        {Icon ? (
          <View style={[styles.iconWrap, { backgroundColor: destructive ? "#ff3b3015" : isDark ? "#2a2a2a" : "#f3f6f4" }]}>
            <Icon size={20} color={destructive ? "#ff3b30" : iconColor} />
          </View>
        ) : null}
        <Text style={[styles.label, { color: destructive ? "#ff3b30" : isDark ? "#fff" : "#222" }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <View style={styles.right}>
        {loading ? <ActivityIndicator size="small" color="#05a31dff" /> : null}
        {value ? <Text style={[styles.value, { color: isDark ? "#aaa" : "#777" }]} numberOfLines={1}>{value}</Text> : null}
        {right}
        {onPress && showChevron && !right && !loading ? <ChevronRight size={18} color={isDark ? "#666" : "#bbb"} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", 
    alignItems: "center",
     justifyContent: "space-between",
      paddingVertical: 12,
       paddingHorizontal: 14,
      borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 52 },
  left: { flexDirection: "row", alignItems: "center", flex: 1, gap: 12 },
  iconWrap: { width: 34, height: 34, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 16, fontWeight: "500", flexShrink: 1 },
  right: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "45%", justifyContent: "flex-end" },
  value: { fontSize: 14 },
});
