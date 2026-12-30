import { Check, X } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";
import GroupAvatar from "./GroupAvatar";

export default function GroupRequestRow({ request, busy, onApprove, onReject }) {
  const user = request?.user || {};
  return <View style={styles.row}><GroupAvatar uri={user.profilePic} size={48} /><View style={styles.copy}><Text style={styles.name}>{user.name || user.username || "LinkApp user"}</Text><Text style={styles.meta}>Requested to join</Text></View>{busy ? <ActivityIndicator color={ChatTokens.primary} /> : <View style={styles.actions}><Pressable accessibilityLabel="Approve request" accessibilityRole="button" onPress={onApprove} style={[styles.action, styles.approve]}><Check color={ChatTokens.primary} size={19} /></Pressable><Pressable accessibilityLabel="Reject request" accessibilityRole="button" onPress={onReject} style={[styles.action, styles.reject]}><X color={ChatTokens.danger} size={19} /></Pressable></View>}</View>;
}

const styles = StyleSheet.create({
  row: { alignItems: "center", borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", minHeight: 72, paddingHorizontal: 16, paddingVertical: 10 },
  copy: { flex: 1, marginLeft: 12 },
  name: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 16, fontWeight: "700" },
  meta: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, marginTop: 3 },
  actions: { flexDirection: "row", gap: 8 },
  action: { alignItems: "center", borderRadius: 20, height: 40, justifyContent: "center", width: 40 },
  approve: { backgroundColor: ChatTokens.outgoingSurface },
  reject: { backgroundColor: "#FFF0F0" },
});
