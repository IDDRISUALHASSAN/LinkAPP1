import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import GroupMemberRow from "../../../../../components/groups/GroupMemberRow";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import GroupSearchField from "../../../../../components/groups/GroupSearchField";
import { demoteGroupAdmin, getGroup, promoteGroupAdmin, removeGroupMember } from "../../../../../services/groups";

export default function GroupMembersScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const id = String(groupId || "");
  const [group, setGroup] = useState(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => { try { const response = await getGroup(id); setGroup(response.group); setError(""); } catch (requestError) { setError(requestError.message || "Could not load members."); } }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const members = useMemo(() => { const list = Array.isArray(group?.members) ? group.members.slice() : []; const rank = { owner: 0, admin: 1, member: 2 }; list.sort((a, b) => (rank[a.role] ?? 3) - (rank[b.role] ?? 3) || String(a.user?.name || "").localeCompare(String(b.user?.name || ""))); const term = query.trim().toLowerCase(); return term ? list.filter((member) => `${member.user?.name || ""} ${member.user?.username || ""}`.toLowerCase().includes(term)) : list; }, [group, query]);
  const role = group?.membership?.role;
  const actionsFor = (member) => {
    if (String(member.userId) === String(group?.owner)) return;
    const options = [];
    if (role === "owner" && member.role === "member") options.push({ text: "Make administrator", onPress: async () => { await promoteGroupAdmin(id, member.userId); load(); } });
    if (role === "owner" && member.role === "admin") options.push({ text: "Remove administrator", onPress: async () => { await demoteGroupAdmin(id, member.userId); load(); } });
    if ((role === "owner" || role === "admin") && member.role === "member") options.push({ text: "Remove member", style: "destructive", onPress: async () => { await removeGroupMember(id, member.userId); load(); } });
    if (!options.length) return;
    Alert.alert(member.user?.name || "Member", "Choose an action", [...options.map((option) => ({ ...option, onPress: async () => { try { await option.onPress(); } catch (error) { Alert.alert("Action failed", error.message); } } })), { text: "Cancel", style: "cancel" }]);
  };
  return <View style={styles.container}><GroupScreenHeader title="Members" subtitle={group ? `${group.memberCount} total` : ""} onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} /><GroupSearchField value={query} onChangeText={setQuery} placeholder="Search members" />{error ? <Text style={styles.error}>{error}</Text> : null}<FlatList data={members} keyExtractor={(member) => String(member._id || member.userId)} ListEmptyComponent={<View style={styles.empty}><Text style={styles.muted}>{query ? "No members found" : "No members to show"}</Text></View>} renderItem={({ item }) => <GroupMemberRow member={item} showChevron={role === "owner" || role === "admin"} onPress={() => actionsFor(item)} />} /></View>;
}

const styles = StyleSheet.create({ container: { backgroundColor: ChatTokens.background, flex: 1 }, error: { color: ChatTokens.danger, fontFamily: Fonts?.sans, fontSize: 13, padding: 16 }, empty: { alignItems: "center", padding: 36 }, muted: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14 } });
