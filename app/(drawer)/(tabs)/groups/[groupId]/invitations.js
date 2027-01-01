import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import GroupInviteLinkRow from "../../../../../components/groups/GroupInviteLinkRow";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import GroupPrimaryButton from "../../../../../components/groups/GroupPrimaryButton";
import { createGroupInvitation, getGroup, listGroupInvitations, revokeGroupInvitation } from "../../../../../services/groups";

const isUsable = (invitation) => invitation?.active === true && (!invitation.expiresAt || new Date(invitation.expiresAt) > new Date());

export default function GroupInvitationsScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const id = String(groupId || "");
  const [group, setGroup] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [creating, setCreating] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [groupResponse, invitationResponse] = await Promise.all([getGroup(id), listGroupInvitations(id)]);
      setGroup(groupResponse.group);
      setInvitations(Array.isArray(invitationResponse.invitations) ? invitationResponse.invitations : []);
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Could not load invitations.");
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const activeInvitation = useMemo(() => invitations.find((invitation) => isUsable(invitation) && invitation.tokenAvailable !== false) || null, [invitations]);
  const history = useMemo(() => invitations.filter((invitation) => invitation._id !== activeInvitation?._id), [activeInvitation, invitations]);
  const canManage = ["owner", "admin"].includes(group?.membership?.role);
  const invitationsEnabled = group?.settings?.invitationsEnabled !== false;

  const create = async () => {
    if (!invitationsEnabled || creating) return;
    setCreating(true);
    setError("");
    try {
      const response = await createGroupInvitation(id, {});
      if (response.invitation) setInvitations((current) => [response.invitation, ...current.filter((item) => item._id !== response.invitation._id)]);
      if (response.existing) Alert.alert("Invitation link already exists", "The existing active link is ready to copy or share.");
    } catch (requestError) {
      setError(requestError.message || "Could not create invitation link.");
    } finally {
      setCreating(false);
    }
  };

  const revoke = (invitation) => Alert.alert("Revoke invitation", "Anyone using this link will no longer be able to join.", [
    { text: "Cancel", style: "cancel" },
    { text: "Revoke", style: "destructive", onPress: async () => {
      try { await revokeGroupInvitation(id, invitation._id); await load(); }
      catch (requestError) { Alert.alert("Could not revoke link", requestError.message); }
    } },
  ]);

  const openInvitation = (invitation) => {
    const token = invitation?.token || invitation?.inviteUrl?.split("/").filter(Boolean).pop();
    if (!token) { Alert.alert("Link unavailable", "This invitation cannot be opened because its token is not available."); return; }
    router.push({ pathname: "/(drawer)/(tabs)/groups/join/[token]", params: { token } });
  };

  const shareInvitation = async (invitation) => {
    if (!invitation?.inviteUrl) { Alert.alert("Link unavailable", "This invitation cannot be shared because its token is not available."); return; }
    try { await Share.share({ message: `Join ${group?.name || "this group"} on LinkApp: ${invitation.inviteUrl}`, url: invitation.inviteUrl }); }
    catch (shareError) { Alert.alert("Could not share link", shareError.message || "Please try again."); }
  };

  if (!group) return <View style={styles.container}><GroupScreenHeader title="Invitation link" onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} />{error ? <Text style={styles.error}>{error}</Text> : <View style={styles.center}><ActivityIndicator color={ChatTokens.primary} /></View>}</View>;
  if (!canManage) return <View style={styles.container}><GroupScreenHeader title="Invitations" onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} /><View style={styles.center}><Text style={styles.muted}>Only administrators can manage invitations.</Text></View></View>;

  return <View style={styles.container}>
    <GroupScreenHeader title="Invitation link" onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} />
    {error ? <Text style={styles.error}>{error}</Text> : null}
    <View style={styles.top}>
      <Text style={styles.heading}>One active link</Text>
      <Text style={styles.copy}>{invitationsEnabled ? "Create one reusable link for this group." : "Invitations are disabled in group permissions."}</Text>
      {!activeInvitation ? <GroupPrimaryButton label="Create invitation link" loading={creating} disabled={!invitationsEnabled} onPress={create} /> : null}
    </View>
    {activeInvitation ? <GroupInviteLinkRow invitation={activeInvitation} onCopy={() => {}} onShare={() => shareInvitation(activeInvitation)} onOpen={() => openInvitation(activeInvitation)} onRevoke={() => revoke(activeInvitation)} /> : <View style={styles.empty}><Text style={styles.muted}>No active invitation link</Text></View>}
    {history.length ? <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showHistory }} onPress={() => setShowHistory((value) => !value)} style={styles.historyToggle}><Text style={styles.historyTitle}>Previous links ({history.length})</Text>{showHistory ? <ChevronUp color={ChatTokens.muted} size={19} /> : <ChevronDown color={ChatTokens.muted} size={19} />}</Pressable>
      {showHistory ? history.map((item) => <GroupInviteLinkRow key={String(item._id)} invitation={item} onRevoke={() => revoke(item)} />) : null}
    </> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { backgroundColor: ChatTokens.background, flex: 1 },
  top: { backgroundColor: ChatTokens.surface, borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, padding: 16 },
  heading: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 17, fontWeight: "700" },
  copy: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, lineHeight: 18, marginBottom: 16, marginTop: 5 },
  error: { color: ChatTokens.danger, fontFamily: Fonts?.sans, fontSize: 13, padding: 16 },
  center: { alignItems: "center", flex: 1, justifyContent: "center", padding: 24 },
  empty: { alignItems: "center", padding: 28 },
  muted: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14, textAlign: "center" },
  historyToggle: { alignItems: "center", borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, borderTopColor: ChatTokens.border, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", justifyContent: "space-between", minHeight: 56, paddingHorizontal: 16 },
  historyTitle: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 14, fontWeight: "700" },
});
