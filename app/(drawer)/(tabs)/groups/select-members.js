import { useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../utils/navigation";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Check, Search } from "lucide-react-native";
import { ChatTokens, Fonts } from "../../../../constants/theme";
import GroupAvatar from "../../../../components/groups/GroupAvatar";
import { addGroupMembers, getGroup, getGroupUserCandidates } from "../../../../services/groups";
import { getGroupCreationDraft, saveGroupCreationDraft } from "../../../../services/groupCreationDraft";

export default function SelectGroupMembersScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const normalizedGroupId = String(groupId || "");
  const addingToGroup = Boolean(normalizedGroupId);
  const [users, setUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const candidatesPromise = getGroupUserCandidates();
        const contextPromise = addingToGroup ? getGroup(normalizedGroupId) : getGroupCreationDraft();
        const [candidates, context] = await Promise.all([candidatesPromise, contextPromise]);
        if (!active) return;
        const activeMemberIds = addingToGroup
          ? new Set((context.group?.members || []).filter((member) => member.status === "active").map((member) => String(member.userId || member.user?._id)))
          : new Set();
        setUsers((Array.isArray(candidates) ? candidates : []).filter((user) => !activeMemberIds.has(String(user._id))));
        setSelectedIds(addingToGroup ? [] : (Array.isArray(context.memberIds) ? context.memberIds.map(String) : []));
      } catch (requestError) {
        if (active) setError(requestError.message || "Could not load LinkApp contacts.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [addingToGroup, normalizedGroupId]);

  const filteredUsers = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter((user) => `${user.name || ""} ${user.username || ""} ${user.PhoneNumber || ""}`.toLowerCase().includes(term));
  }, [query, users]);

  const toggle = (userId) => setSelectedIds((current) => current.includes(String(userId)) ? current.filter((id) => id !== String(userId)) : [...current, String(userId)]);

  const done = async () => {
    if (!addingToGroup) {
      await saveGroupCreationDraft({ memberIds: selectedIds });
      goBackOrFallback(router, "/(drawer)/(tabs)/groups");
      return;
    }
    if (!selectedIds.length) {
      router.replace({ pathname: "/(drawer)/(tabs)/groups/[groupId]/info", params: { groupId: normalizedGroupId } });
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await addGroupMembers(normalizedGroupId, selectedIds);
      Alert.alert("Members added", `${response.addedCount || 0} member${response.addedCount === 1 ? "" : "s"} added to the group.`, [
        { text: "Done", onPress: () => router.replace({ pathname: "/(drawer)/(tabs)/groups/[groupId]/info", params: { groupId: normalizedGroupId } }) },
      ]);
    } catch (requestError) {
      setError(requestError.message || "Could not add members.");
    } finally {
      setSaving(false);
    }
  };

  return <SafeAreaView style={styles.safeArea}>
    <View style={styles.header}><Pressable accessibilityLabel="Go back" accessibilityRole="button" onPress={() => addingToGroup ? router.replace({ pathname: "/(drawer)/(tabs)/groups/[groupId]/info", params: { groupId: normalizedGroupId } }) : goBackOrFallback(router, "/(drawer)/(tabs)/groups")} style={styles.headerButton}><Text style={styles.backText}>Back</Text></Pressable><Text style={styles.title}>{addingToGroup ? "Add members" : "Select members"}</Text><Pressable accessibilityRole="button" accessibilityState={{ disabled: saving }} disabled={saving} onPress={done} style={styles.headerButton}>{saving ? <ActivityIndicator color={ChatTokens.primary} size="small" /> : <Text style={styles.doneText}>{addingToGroup ? "Add" : "Done"}</Text>}</Pressable></View>
    <View style={styles.countRow}><Text style={styles.countText}>{selectedIds.length} selected</Text><Text style={styles.countHint}>{addingToGroup ? "Only new members are shown" : "You can add members later"}</Text></View>
    <View style={styles.searchRow}><Search color={ChatTokens.muted} size={19} /><TextInput accessibilityLabel="Search LinkApp contacts" onChangeText={setQuery} placeholder="Search contacts" placeholderTextColor={ChatTokens.muted} style={styles.searchInput} value={query} /></View>
    {error ? <Text style={styles.error}>{error}</Text> : null}
    {loading ? <View style={styles.center}><ActivityIndicator color={ChatTokens.primary} size="large" /></View> : <FlatList data={filteredUsers} keyExtractor={(item) => String(item._id || item.PhoneNumber)} ListEmptyComponent={<View style={styles.center}><Text style={styles.empty}>{query ? "No members found" : addingToGroup ? "All available contacts are already members" : "No LinkApp contacts found"}</Text></View>} renderItem={({ item }) => { const id = String(item._id); const selected = selectedIds.includes(id); return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={() => toggle(id)} style={[styles.userRow, selected && styles.selectedRow]}><GroupAvatar uri={item.profilePic} size={48} /><View style={styles.userCopy}><Text style={styles.userName}>{item.name || item.username || "LinkApp user"}</Text><Text style={styles.userMeta}>{item.PhoneNumber || item.username || ""}</Text></View>{selected ? <Check color={ChatTokens.primary} size={22} strokeWidth={2.6} /> : <View style={styles.unselected} />}</Pressable>; }} />}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: ChatTokens.background, flex: 1 },
  header: { alignItems: "center", backgroundColor: ChatTokens.surface, borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", justifyContent: "space-between", minHeight: 60, paddingHorizontal: 12 },
  headerButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 55 },
  backText: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14, fontWeight: "600" },
  title: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 17, fontWeight: "700" },
  doneText: { color: ChatTokens.primary, fontFamily: Fonts?.sans, fontSize: 14, fontWeight: "700", textAlign: "right" },
  countRow: { backgroundColor: ChatTokens.surface, flexDirection: "row", justifyContent: "space-between", minHeight: 44, paddingHorizontal: 16, paddingVertical: 12 },
  countText: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 14, fontWeight: "700" },
  countHint: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 12 },
  searchRow: { alignItems: "center", backgroundColor: ChatTokens.surface, borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", marginBottom: 8, paddingHorizontal: 16, paddingVertical: 8 },
  searchInput: { color: ChatTokens.text, flex: 1, fontFamily: Fonts?.sans, fontSize: 16, marginLeft: 8, minHeight: 40 },
  userRow: { alignItems: "center", borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", minHeight: 72, paddingHorizontal: 16, paddingVertical: 10 },
  selectedRow: { backgroundColor: ChatTokens.outgoingSurface },
  userCopy: { flex: 1, marginLeft: 12, minWidth: 0 },
  userName: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 16, fontWeight: "700" },
  userMeta: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, marginTop: 3 },
  unselected: { borderColor: ChatTokens.border, borderRadius: 11, borderWidth: 1.5, height: 22, width: 22 },
  center: { alignItems: "center", flex: 1, justifyContent: "center", padding: 24 },
  empty: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14, textAlign: "center" },
  error: { color: ChatTokens.danger, fontFamily: Fonts?.sans, fontSize: 14, paddingHorizontal: 16, paddingVertical: 10, textAlign: "center" },
});
