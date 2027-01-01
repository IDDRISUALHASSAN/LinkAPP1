import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import { disconnectGroupSocket, initGroupSocket, joinGroupSocket, loadGroupHistory } from "../../../../../services/groupSocket";
import { getUserId } from "../../../../../services/api";
import { formatGroupMessageTime } from "../../../../../services/groupFormatters";
import GroupAttachmentViewer from "../../../../../components/groups/GroupAttachmentViewer";

export default function GroupMediaScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const id = String(groupId || "");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const userId = await getUserId();
      if (!userId) throw new Error("Sign in again to view group media.");
      initGroupSocket(userId);
      await joinGroupSocket(id);
      let collected = [];
      let before = null;
      // Page back through up to 400 messages to collect shared media.
      for (let page = 0; page < 8; page += 1) {
        const response = await loadGroupHistory(
          id,
          before ? { limit: 100, before } : { limit: 100 },
        );
        const messages = Array.isArray(response.messages)
          ? response.messages
          : [];
        collected = [...messages, ...collected];
        if (messages.length < 100) break;
        before = messages[0]?.createdAt;
      }
      const media = collected
        .filter((message) => !message.deletedAt)
        .flatMap((message) =>
          (Array.isArray(message.attachments) ? message.attachments : []).map(
            (attachment) => ({ message, attachment }),
          ),
        )
        .filter((entry) => entry.attachment?.url);
      setItems(media);
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Could not load shared media.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => disconnectGroupSocket();
    }, [load]),
  );

  return (
    <View style={styles.container}>
      <GroupScreenHeader
        title="Media and documents"
        onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")}
      />
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={ChatTokens.primary} size="large" />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(entry, index) => `${entry.message._id}-${index}`}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.muted}>No shared media yet</Text>
            </View>
          }
          contentContainerStyle={styles.list}
          renderItem={({ item: entry }) => {
            const { message, attachment } = entry;
            const senderName = message.sender?.name || message.sender?.username || "Member";
            const previewMessage = { ...message, attachments: [attachment] };
            return <View style={styles.mediaItem}><GroupAttachmentViewer message={previewMessage} /><Text style={styles.caption}>{senderName} · {formatGroupMessageTime(message.createdAt)}</Text></View>;
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: ChatTokens.background, flex: 1 },
  list: { paddingBottom: 24 },
  center: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  muted: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14 },
  error: {
    color: ChatTokens.danger,
    fontFamily: Fonts?.sans,
    fontSize: 14,
    textAlign: "center",
  },
  mediaItem: { borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, padding: 8 },
  tile: { padding: 8 },
  image: { borderRadius: 12, height: 180, width: "100%" },
  caption: {
    color: ChatTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 12,
    marginTop: 4,
  },
  fileRow: {
    alignItems: "center",
    borderBottomColor: ChatTokens.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  fileCopy: { flex: 1, marginLeft: 12 },
  fileName: {
    color: ChatTokens.text,
    fontFamily: Fonts?.sans,
    fontSize: 15,
    fontWeight: "600",
  },
  fileMeta: {
    color: ChatTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 12,
    marginTop: 2,
  },
});
