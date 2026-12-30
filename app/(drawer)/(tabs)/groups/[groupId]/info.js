import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useCallback, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import GroupAvatar from "../../../../../components/groups/GroupAvatar";
import GroupInfoSection from "../../../../../components/groups/GroupInfoSection";
import GroupMemberRow from "../../../../../components/groups/GroupMemberRow";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import GroupSettingRow from "../../../../../components/groups/GroupSettingRow";
import { deleteGroup, getGroup, leaveGroup, transferGroupOwnership, updateGroupMembershipNotifications, uploadGroupPicture } from "../../../../../services/groups";
import { formatGroupMemberCount, formatGroupRole, formatSettingValue } from "../../../../../services/groupFormatters";

export default function GroupInfoScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const id = String(groupId || "");
  const [group, setGroup] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await getGroup(id);
      setGroup(response.group);
      if (["owner", "admin"].includes(response.group?.membership?.role)) {
        const requestResponse = await fetchPendingCount(id);
        setPendingCount(requestResponse);
      }
      setError("");
    } catch (requestError) { setError(requestError.message || "Could not load group information."); }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const exit = () => Alert.alert("Leave group", "You will stop receiving new group messages.", [{ text: "Cancel", style: "cancel" }, { text: "Leave", style: "destructive", onPress: async () => { try { await leaveGroup(id); router.replace("/(drawer)/(tabs)/home"); } catch (requestError) { Alert.alert("Could not leave group", requestError.message); } } }]);

  const destroyGroup = () => Alert.alert("Delete group", "The group, its membership and its invitation links will be closed. This cannot be undone.", [{ text: "Cancel", style: "cancel" }, { text: "Delete group", style: "destructive", onPress: async () => { try { await deleteGroup(id); router.replace("/(drawer)/(tabs)/home"); } catch (requestError) { Alert.alert("Could not delete group", requestError.message); } } }]);

  const transfer = () => {
    const candidates = members.filter((member) => ["admin", "member"].includes(member.role) && member.userId);
    if (!candidates.length) { Alert.alert("No eligible members", "Promote a member to administrator before transferring ownership."); return; }
    const options = candidates.slice(0, 6).map((member) => ({ text: member.user?.name || "Member", onPress: async () => { try { await transferGroupOwnership(id, member.userId); Alert.alert("Ownership transferred", "You are now an administrator."); await load(); } catch (requestError) { Alert.alert("Could not transfer ownership", requestError.message); } } }));
    Alert.alert("Transfer ownership", "Choose the new group owner.", [...options, { text: "Cancel", style: "cancel" }]);
  };

  const canEditInfo = group.settings?.editInfo === "everyone" || ["owner", "admin"].includes(role);

  const toggleMute = async () => {
    const muted = Boolean(group.membership?.mutedUntil && new Date(group.membership.mutedUntil) > new Date());
    try {
      const response = await updateGroupMembershipNotifications(id, { muted: !muted });
      setGroup((current) => ({ ...current, membership: response.group?.membership || current.membership }));
    } catch (requestError) { Alert.alert("Could not update", requestError.message); }
  };

  const toggleNotifications = async () => {
    const enabled = group.membership?.notificationEnabled !== false;
    try {
      const response = await updateGroupMembershipNotifications(id, { notificationEnabled: !enabled });
      setGroup((current) => ({ ...current, membership: response.group?.membership || current.membership }));
    } catch (requestError) { Alert.alert("Could not update", requestError.message); }
  };

  const toggleArchive = async () => {
    const archived = group.membership?.archived === true;
    try {
      const response = await updateGroupMembershipNotifications(id, { archived: !archived });
      setGroup((current) => ({ ...current, membership: response.group?.membership || current.membership }));
    } catch (requestError) { Alert.alert("Could not update", requestError.message); }
  };

  const changePicture = async () => {
    if (!canEditInfo) { Alert.alert("Not allowed", "Only administrators can change the group picture."); return; }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert("Permission needed", "Allow photo access to change the group picture."); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, allowsEditing: true });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    try { await uploadGroupPicture(id, { uri: asset.uri, name: "group-picture.jpg", type: "image/jpeg" }); await load(); } catch (requestError) { Alert.alert("Could not update picture", requestError.message); }
  };

  const editField = (field, current) => {
    if (!canEditInfo) { Alert.alert("Not allowed", "Only administrators can edit group information."); return; }
    Alert.prompt ? Alert.prompt(field === "name" ? "Group name" : "Description", undefined, async (value) => { if (value === null || value === undefined) return; try { await updateGroup(id, { [field]: value }); await load(); } catch (requestError) { Alert.alert("Could not update", requestError.message); } }, undefined, current || "") : null;
  };

  if (error && !group) return <View style={styles.center}><Text style={styles.error}>{error}</Text></View>;
  if (!group) return <View style={styles.center}><Text style={styles.muted}>Loading group information…</Text></View>;
  const members = Array.isArray(group.members) ? group.members : [];
  const role = group.membership?.role || "member";
  const admins = members.filter((member) => ["owner", "admin"].includes(member.role));
  return <View style={styles.container}>
    <GroupScreenHeader title="Group information" onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} />
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.identity}><GroupAvatar uri={group.picture?.url} size={72} /><Text style={styles.groupName}>{group.name}</Text><Text style={styles.memberCount}>{formatGroupMemberCount(group.memberCount)} · {formatGroupRole(role)}</Text>{group.description ? <Text style={styles.description}>{group.description}</Text> : null}{canEditInfo ? <Text style={styles.editHint} onPress={changePicture}>Change photo</Text> : null}</View>
      <GroupInfoSection title="Group directory">
        <GroupSettingRow label="Members" value={formatGroupMemberCount(group.memberCount)} onPress={() => router.push({ pathname: "/(drawer)/(tabs)/groups/[groupId]/members", params: { groupId: id } })} />
        <GroupSettingRow label="Administrators" value={`${admins.length}`} onPress={() => router.push({ pathname: "/(drawer)/(tabs)/groups/[groupId]/admins", params: { groupId: id } })} />
        {["owner", "admin"].includes(role) && pendingCount > 0 ? <GroupSettingRow label="Pending requests" value={`${pendingCount}`} onPress={() => router.push({ pathname: "/(drawer)/(tabs)/groups/[groupId]/requests", params: { groupId: id } })} /> : null}
      </GroupInfoSection>
      <GroupInfoSection title="Group settings">
        {canEditInfo ? <GroupSettingRow label="Edit group info" value="Name and description" onPress={() => router.push({ pathname: "/(drawer)/(tabs)/groups/[groupId]/edit", params: { groupId: id } })} /> : null}
        <GroupSettingRow label="Permissions" value="Group rules" onPress={() => router.push({ pathname: "/(drawer)/(tabs)/groups/[groupId]/permissions", params: { groupId: id } })} />
        <GroupSettingRow label="Invitations" value={formatSettingValue("invitationsEnabled", group.settings?.invitationsEnabled)} onPress={() => router.push({ pathname: "/(drawer)/(tabs)/groups/[groupId]/invitations", params: { groupId: id } })} />
        <GroupSettingRow label="Media and documents" value="Shared files" onPress={() => router.push({ pathname: "/(drawer)/(tabs)/groups/[groupId]/media", params: { groupId: id } })} />
      </GroupInfoSection>
      {members.length ? <GroupInfoSection title="Members"><View style={styles.preview}>{members.slice(0, 3).map((member) => <GroupMemberRow key={String(member._id || member.userId)} member={member} />)}</View><GroupSettingRow label="View all members" onPress={() => router.push({ pathname: "/(drawer)/(tabs)/groups/[groupId]/members", params: { groupId: id } })} /></GroupInfoSection> : null}
      <GroupInfoSection title="Notifications">
        <GroupSettingRow
          label="Mute notifications"
          value={group.membership?.mutedUntil && new Date(group.membership.mutedUntil) > new Date() ? "Muted" : "Not muted"}
          onPress={toggleMute}
        />
        <GroupSettingRow
          label="Message notifications"
          value={group.membership?.notificationEnabled === false ? "Off" : "On"}
          onPress={toggleNotifications}
        />
        <GroupSettingRow
          label="Archive group"
          value={group.membership?.archived === true ? "Archived" : "Not archived"}
          onPress={toggleArchive}
        />
      </GroupInfoSection>
      <GroupInfoSection title="Group actions">
        {role === "owner" ? <GroupSettingRow label="Transfer ownership" onPress={transfer} /> : null}
        {role === "owner" ? <GroupSettingRow label="Delete group" destructive onPress={destroyGroup} /> : null}
        <GroupSettingRow label={role === "owner" ? "Transfer ownership required before leaving" : "Leave group"} destructive={role !== "owner"} onPress={role === "owner" ? undefined : exit} />
      </GroupInfoSection>
    </ScrollView>
  </View>;
}

async function fetchPendingCount(groupId) {
  const { listGroupRequests } = await import("../../../../../services/groups");
  const response = await listGroupRequests(groupId);
  return Array.isArray(response.requests) ? response.requests.length : 0;
}

const styles = StyleSheet.create({
  container: { backgroundColor: ChatTokens.background, flex: 1 },
  content: { paddingBottom: 32 },
  identity: { alignItems: "center", backgroundColor: ChatTokens.surface, paddingHorizontal: 24, paddingVertical: 24 },
  groupName: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 20, fontWeight: "700", marginTop: 12, textAlign: "center" },
  memberCount: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, marginTop: 4 },
  description: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 14, lineHeight: 20, marginTop: 12, maxWidth: 320, textAlign: "center" },
  editHint: { color: ChatTokens.primary, fontFamily: Fonts?.sans, fontSize: 13, fontWeight: "700", marginTop: 10, padding: 6 },
  preview: { backgroundColor: ChatTokens.surface },
  center: { alignItems: "center", backgroundColor: ChatTokens.background, flex: 1, justifyContent: "center", padding: 24 },
  muted: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14 },
  error: { color: ChatTokens.danger, fontFamily: Fonts?.sans, fontSize: 14, textAlign: "center" },
});
