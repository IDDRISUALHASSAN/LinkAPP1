import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import GroupChoiceRow from "../../../../../components/groups/GroupChoiceRow";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import GroupSettingRow from "../../../../../components/groups/GroupSettingRow";
import { getGroup, updateGroupSettings } from "../../../../../services/groups";
import { formatSettingValue } from "../../../../../services/groupFormatters";

const choices = {
  editInfo: [{ value: "everyone", label: "Everyone" }, { value: "admins", label: "Only administrators" }],
  sendMessages: [{ value: "everyone", label: "Everyone" }, { value: "admins", label: "Only administrators" }],
  addMembers: [{ value: "everyone", label: "Everyone" }, { value: "admins", label: "Only administrators" }],
  approveNewMembers: [{ value: false, label: "Disabled" }, { value: true, label: "Enabled" }],
  invitationsEnabled: [{ value: false, label: "Disabled" }, { value: true, label: "Enabled" }],
};

const labels = { editInfo: "Who can edit group information", sendMessages: "Who can send messages", addMembers: "Who can add members", approveNewMembers: "Approve new members", invitationsEnabled: "Invitation links" };

export default function GroupPermissionsScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const id = String(groupId || "");
  const [group, setGroup] = useState(null);
  const [editingKey, setEditingKey] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => { try { const response = await getGroup(id); setGroup(response.group); setError(""); } catch (requestError) { setError(requestError.message || "Could not load permissions."); } }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const choose = async (key, value) => { setSaving(true); setError(""); try { await updateGroupSettings(id, { [key]: value }); setEditingKey(null); await load(); } catch (requestError) { setError(requestError.message || "Could not save permission."); } finally { setSaving(false); } };
  if (!group) return <View style={styles.center}>{error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={ChatTokens.primary} />}</View>;
  if (editingKey) return <View style={styles.container}><GroupScreenHeader title={labels[editingKey]} onBack={() => setEditingKey(null)} />{saving ? <ActivityIndicator color={ChatTokens.primary} style={styles.spinner} /> : choices[editingKey].map((choice) => <GroupChoiceRow key={String(choice.value)} label={choice.label} selected={group.settings?.[editingKey] === choice.value} onPress={() => choose(editingKey, choice.value)} />)}{error ? <Text style={styles.error}>{error}</Text> : null}</View>;
  const role = group.membership?.role;
  if (!["owner", "admin"].includes(role)) return <View style={styles.container}><GroupScreenHeader title="Permissions" onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} /><View style={styles.center}><Text style={styles.muted}>Only administrators can change group permissions.</Text></View></View>;
  return <View style={styles.container}><GroupScreenHeader title="Permissions" onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} /><View style={styles.list}><GroupSettingRow label={labels.editInfo} value={formatSettingValue("editInfo", group.settings?.editInfo)} onPress={() => setEditingKey("editInfo")} /><GroupSettingRow label={labels.sendMessages} value={formatSettingValue("sendMessages", group.settings?.sendMessages)} onPress={() => setEditingKey("sendMessages")} /><GroupSettingRow label={labels.addMembers} value={formatSettingValue("addMembers", group.settings?.addMembers)} onPress={() => setEditingKey("addMembers")} /><GroupSettingRow label={labels.approveNewMembers} value={formatSettingValue("approveNewMembers", group.settings?.approveNewMembers)} onPress={() => setEditingKey("approveNewMembers")} /></View>{error ? <Text style={styles.error}>{error}</Text> : null}<Text style={styles.note}>These rules are enforced by the server for group actions and messages.</Text></View>;
}

const styles = StyleSheet.create({ container: { backgroundColor: ChatTokens.background, flex: 1 }, list: { backgroundColor: ChatTokens.surface, marginTop: 8 }, center: { alignItems: "center", flex: 1, justifyContent: "center", padding: 24 }, spinner: { margin: 20 }, muted: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14, textAlign: "center" }, error: { color: ChatTokens.danger, fontFamily: Fonts?.sans, fontSize: 13, padding: 16 }, note: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 12, lineHeight: 18, padding: 16 } });
