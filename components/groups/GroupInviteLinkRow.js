import { Clipboard, Copy, ChevronRight, Link, Share2 } from "lucide-react-native";
import * as ClipboardAPI from "expo-clipboard";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";
import { formatInvitationUsage } from "../../services/groupFormatters";

export default function GroupInviteLinkRow({ invitation, onCopy, onShare, onOpen, onRevoke, onRevoked }) {
  const canUseLink = invitation?.active === true && invitation?.tokenAvailable !== false && Boolean(invitation?.inviteUrl);
  const copy = async () => {
    if (!canUseLink) return;
    try {
      await ClipboardAPI.setStringAsync(invitation.inviteUrl);
      onCopy?.();
      Alert.alert("Copied", "Invitation link copied to clipboard.");
    } catch (error) {
      Alert.alert("Could not copy link", error.message || "Please try again.");
    }
  };
  const revoke = onRevoke || onRevoked;
  return <View style={styles.row}>
    <View style={styles.icon}><Link color={ChatTokens.primary} size={20} /></View>
    <View style={styles.copy}><Text style={styles.title}>{invitation?.active ? "Active invitation link" : "Previous invitation link"}</Text><Text numberOfLines={1} style={styles.url}>{invitation?.inviteUrl || "Link token unavailable"}</Text><Text style={styles.meta}>{formatInvitationUsage(invitation?.uses, invitation?.maxUses)}</Text></View>
    {canUseLink ? <Pressable accessibilityLabel="Copy invitation link" accessibilityRole="button" onPress={copy} style={styles.button}><Copy color={ChatTokens.primary} size={19} /></Pressable> : null}
    {canUseLink ? <Pressable accessibilityLabel="Share invitation link" accessibilityRole="button" onPress={onShare} style={styles.button}><Share2 color={ChatTokens.primary} size={19} /></Pressable> : null}
    {canUseLink ? <Pressable accessibilityLabel="Open invitation link" accessibilityRole="button" onPress={onOpen} style={styles.button}><ChevronRight color={ChatTokens.primary} size={21} /></Pressable> : null}
    {invitation?.active ? <Pressable accessibilityLabel="Revoke invitation link" accessibilityRole="button" onPress={revoke} style={styles.button}><Clipboard color={ChatTokens.danger} size={19} /></Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  row: { alignItems: "center", borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", minHeight: 82, paddingHorizontal: 16 },
  icon: { alignItems: "center", backgroundColor: ChatTokens.outgoingSurface, borderRadius: 20, height: 40, justifyContent: "center", width: 40 },
  copy: { flex: 1, marginLeft: 12, minWidth: 0 },
  title: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 15, fontWeight: "700" },
  url: { color: ChatTokens.primary, fontFamily: Fonts?.sans, fontSize: 12, marginTop: 3 },
  meta: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 12, marginTop: 3 },
  button: { alignItems: "center", height: 44, justifyContent: "center", width: 40 },
});
