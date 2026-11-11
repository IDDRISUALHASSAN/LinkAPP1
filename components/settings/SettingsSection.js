import { StyleSheet, Text, View } from "react-native";

export default function SettingsSection({ title, children, isDark }) {
  return (
    <View style={styles.section}>
      {title ? (
        <Text style={[styles.title, { color: isDark ? "#9aa0a6" : "#666" }]}>{title}</Text>
      ) : null}
      <View style={[styles.card, { backgroundColor: isDark ? "#1e1e1e" : "#fff", borderColor: isDark ? "#333" : "#eee" }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 22, paddingHorizontal: 16 },
  title: { fontSize: 13, fontWeight: "700", marginBottom: 8, marginLeft: 4, textTransform: "uppercase", letterSpacing: 0.5 },
  card: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
});
