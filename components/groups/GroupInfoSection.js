import { StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";

export default function GroupInfoSection({ title, children }) {
  return <View style={styles.section}><Text style={styles.title}>{title}</Text>{children}</View>;
}

const styles = StyleSheet.create({
  section: { marginTop: 20 },
  title: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 12, fontWeight: "700", marginBottom: 6, paddingHorizontal: 16, textTransform: "uppercase" },
});
