import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import GroupMemberRow from "../../../../../components/groups/GroupMemberRow";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import { getGroup } from "../../../../../services/groups";

export default function GroupAdminsScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const [admins, setAdmins] = useState([]);
  const [error, setError] = useState("");
  const load = useCallback(async () => { try { const response = await getGroup(String(groupId || "")); setAdmins((response.group?.members || []).filter((member) => ["owner", "admin"].includes(member.role))); } catch (requestError) { setError(requestError.message || "Could not load administrators."); } }, [groupId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return <View style={styles.container}><GroupScreenHeader title="Administrators" onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} />{error ? <Text style={styles.error}>{error}</Text> : <FlatList data={admins} keyExtractor={(member) => String(member._id || member.userId)} ListEmptyComponent={<View style={styles.empty}><Text style={styles.muted}>No administrators found.</Text></View>} renderItem={({ item }) => <GroupMemberRow member={item} />} />}</View>;
}

const styles = StyleSheet.create({ container: { backgroundColor: ChatTokens.background, flex: 1 }, error: { color: ChatTokens.danger, fontFamily: Fonts?.sans, padding: 16 }, empty: { alignItems: "center", padding: 36 }, muted: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14 } });
