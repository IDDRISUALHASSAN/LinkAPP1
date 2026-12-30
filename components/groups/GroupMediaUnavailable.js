import { FileQuestion } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";

export default function GroupMediaUnavailable() {
  return <View style={styles.container}><FileQuestion color={ChatTokens.muted} size={36} strokeWidth={1.6} /><Text style={styles.title}>Media and documents</Text><Text style={styles.copy}>Group attachments are not available yet.</Text></View>;
}

const styles = StyleSheet.create({
  container: { alignItems: "center", backgroundColor: ChatTokens.background, flex: 1, justifyContent: "center", padding: 28 },
  title: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 18, fontWeight: "700", marginTop: 16 },
  copy: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14, marginTop: 8, textAlign: "center" },
});
