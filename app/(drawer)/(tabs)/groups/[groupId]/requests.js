import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import GroupRequestRow from "../../../../../components/groups/GroupRequestRow";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import { approveGroupRequest, getGroup, listGroupRequests, rejectGroupRequest } from "../../../../../services/groups";

export default function GroupRequestsScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const id = String(groupId || "");
  const [requests, setRequests] = useState([]);
  const [group, setGroup] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => { try { const [groupResponse, requestResponse] = await Promise.all([getGroup(id), listGroupRequests(id)]); setGroup(groupResponse.group); setRequests(Array.isArray(requestResponse.requests) ? requestResponse.requests : []); setError(""); } catch (requestError) { setError(requestError.message || "Could not load pending requests."); } }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const resolve = async (request, action) => { setBusyId(String(request._id)); try { if (action === "approve") await approveGroupRequest(id, request._id); else await rejectGroupRequest(id, request._id); await load(); } catch (requestError) { Alert.alert("Request not updated", requestError.message); } finally { setBusyId(null); } };
  if (group && !["owner", "admin"].includes(group.membership?.role)) return <View style={styles.center}><Text style={styles.muted}>Only administrators can review requests.</Text></View>;
  return <View style={styles.container}><GroupScreenHeader title="Pending requests" subtitle={`${requests.length} pending`} onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} />{error ? <Text style={styles.error}>{error}</Text> : null}{requests.length ? <FlatList data={requests} keyExtractor={(item) => String(item._id)} renderItem={({ item }) => <GroupRequestRow busy={busyId === String(item._id)} onApprove={() => resolve(item, "approve")} onReject={() => resolve(item, "reject")} request={item} />} /> : <View style={styles.center}>{group ? <Text style={styles.muted}>No pending requests</Text> : <ActivityIndicator color={ChatTokens.primary} />}</View>}</View>;
}

const styles = StyleSheet.create({ container: { backgroundColor: ChatTokens.background, flex: 1 }, center: { alignItems: "center", flex: 1, justifyContent: "center", padding: 24 }, muted: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14, textAlign: "center" }, error: { color: ChatTokens.danger, fontFamily: Fonts?.sans, padding: 16 } });
