import { Search } from "lucide-react-native";
import { StyleSheet, TextInput, View } from "react-native";
import { ChatTokens } from "../../constants/theme";

export default function GroupSearchField({ value, onChangeText, placeholder = "Search" }) {
  return <View style={styles.container}><Search color={ChatTokens.muted} size={19} /><TextInput accessibilityLabel={placeholder} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={ChatTokens.muted} style={styles.input} value={value} /></View>;
}

const styles = StyleSheet.create({
  container: { alignItems: "center", backgroundColor: ChatTokens.surface, borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", minHeight: 52, paddingHorizontal: 16 },
  input: { color: ChatTokens.text, flex: 1, fontSize: 16, marginLeft: 8 },
});
