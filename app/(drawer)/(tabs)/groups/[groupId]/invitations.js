import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import GroupInviteLinkRow from "../../../../../components/groups/GroupInviteLinkRow";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import GroupPrimaryButton from "../../../../../components/groups/GroupPrimaryButton";
import { createGroupInvitation, getGroup, listGroupInvitations, revokeGroupInvitation } from "../../../../../services/groups";

export default function GroupInvitationsScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const id = String(groupId || "");
  const [group, setGroup] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => { try { const [groupResponse, invitationResponse] = await Promise.all([getGroup(id), listGroupInvitations(id)]); setGroup(groupResponse.group); setInvitations(Array.isArray(invitationResponse.invitations) ? invitationResponse.invitations : []); setError(""); } catch (requestError) { setError(requestError.message || "Could not load invitations."); } }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const create = async () => { setCreating(true); setError(""); try { const response = await createGroupInvitation(id, {}); if (response.invitation) setInvitations((current) => [response.invitation, ...current]); } catch (requestError) { setError(requestError.message || "Could not create invitation link."); } finally { setCreating(false); } };
  const revoke = (invitation) => Alert.alert("Revoke invitation", "Anyone using this link will no longer be able to join.", [{ text: "Cancel", style: "cancel" }, { text: "Revoke", style: "destructive", onPress: async () => { try { await revokeGroupInvitation(id, invitation._id); await load(); } catch (requestError) { Alert.alert("Could not revoke link", requestError.message); } } }]);
  const canManage = ["owner", "admin"].includes(group?.membership?.role);
  return <View style={styles.container}><GroupScreenHeader title="Invitations" onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} />{error ? <Text style={styles.error}>{error}</Text> : null}{group && !canManage ? <View style={styles.center}><Text style={styles.muted}>Only administrators can manage invitations.</Text></View> : <><View style={styles.top}><Text style={styles.heading}>Invitation link</Text><Text style={styles.copy}>Create a link when you want people to join this group.</Text><GroupPrimaryButton label="Create invitation link" loading={creating} onPress={create} /></View><FlatList data={invitations} keyExtractor={(item) => String(item._id)} ListEmptyComponent={<View style={styles.empty}><Text style={styles.muted}>No invitation links</Text></View>} renderItem={({ item }) => <GroupInviteLinkRow invitation={item} onRevoked={() => revoke(item)} />} /></>}</View>;
}

const styles = StyleSheet.create({ container: { backgroundColor: ChatTokens.background, flex: 1 }, top: { backgroundColor: ChatTokens.surface, borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, padding: 16 }, heading: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 17, fontWeight: "700" }, copy: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, lineHeight: 18, marginBottom: 16, marginTop: 5 }, error: { color: ChatTokens.danger, fontFamily: Fonts?.sans, fontSize: 13, padding: 16 }, center: { alignItems: "center", flex: 1, justifyContent: "center", padding: 24 }, empty: { alignItems: "center", padding: 36 }, muted: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14 } });
