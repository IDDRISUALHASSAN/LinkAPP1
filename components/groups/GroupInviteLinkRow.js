import { Clipboard, Copy, Link, Share2 } from "lucide-react-native";
import * as ClipboardAPI from "expo-clipboard";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";
import { formatInvitationUsage } from "../../services/groupFormatters";

export default function GroupInviteLinkRow({ invitation, onRevoked }) {
  const copy = async () => {
    if (!invitation?.inviteUrl) return;
    await ClipboardAPI.setStringAsync(invitation.inviteUrl);
    Alert.alert("Copied", "Invitation link copied to clipboard.");
  };
  return <View style={styles.row}><View style={styles.icon}><Link color={ChatTokens.primary} size={20} /></View><View style={styles.copy}><Text style={styles.title}>{invitation?.active ? "Active invitation link" : "Revoked invitation link"}</Text><Text style={styles.meta}>{formatInvitationUsage(invitation?.uses, invitation?.maxUses)}</Text></View>{invitation?.inviteUrl ? <Pressable accessibilityLabel="Copy invitation link" accessibilityRole="button" onPress={copy} style={styles.button}><Copy color={ChatTokens.primary} size={19} /></Pressable> : null}{invitation?.active ? <Pressable accessibilityLabel="Revoke invitation link" accessibilityRole="button" onPress={onRevoked} style={styles.button}><Clipboard color={ChatTokens.danger} size={19} /></Pressable> : null}</View>;
}

const styles = StyleSheet.create({
  row: { alignItems: "center", borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", minHeight: 72, paddingHorizontal: 16 },
  icon: { alignItems: "center", backgroundColor: ChatTokens.outgoingSurface, borderRadius: 20, height: 40, justifyContent: "center", width: 40 },
  copy: { flex: 1, marginLeft: 12 },
  title: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 15, fontWeight: "700" },
  meta: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 12, marginTop: 3 },
  button: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
});
