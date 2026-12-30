import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import ChatComposer from "../../../../../components/chat/ChatComposer";
import GroupAccessState from "../../../../../components/groups/GroupAccessState";
import GroupAvatar from "../../../../../components/groups/GroupAvatar";
import GroupMessageBubble from "../../../../../components/groups/GroupMessageBubble";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import GroupSystemEvent from "../../../../../components/groups/GroupSystemEvent";
import { getGroup } from "../../../../../services/groups";
import { uploadGroupAttachment } from "../../../../../services/groups";
import { clearGroupDraft, getGroupDraft, saveGroupDraft } from "../../../../../services/groupDrafts";
import { getPendingGroupMessages, savePendingGroupMessages } from "../../../../../services/groupOutbox";
import { formatGroupMemberCount } from "../../../../../services/groupFormatters";
import { getUserId } from "../../../../../services/api";
import { setActiveNotificationChat } from "../../../../../services/notifications";
import { disconnectGroupSocket, deleteGroupMessage, initGroupSocket, joinGroupSocket, loadGroupHistory, markGroupRead, reactToGroupMessage, sendGroupMessage, setGroupTyping, subscribeGroupEvent } from "../../../../../services/groupSocket";

const messageId = (message) => String(message?._id || "");
const clientIdFor = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const senderIdFor = (message) => String(message?.sender?._id || message?.sender || "");

function upsertMessage(items, incoming) {
  if (!incoming) return items;
  const index = items.findIndex((item) => (incoming._id && messageId(item) === messageId(incoming)) || (incoming.clientId && item.clientId === incoming.clientId));
  if (index < 0) return [...items, incoming];
  const next = [...items];
  next[index] = { ...next[index], ...incoming, localStatus: undefined };
  return next;
}

export default function GroupChatScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const normalizedGroupId = String(groupId || "");
  const listRef = useRef(null);
  const typingTimeout = useRef(null);
  const pendingRef = useRef([]);
  const [group, setGroup] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [myUserId, setMyUserId] = useState(null);
  const [typingUser, setTypingUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [sendingAttachment, setSendingAttachment] = useState(false);
  const [attachmentMenuVisible, setAttachmentMenuVisible] = useState(false);
  const [error, setError] = useState("");
  const [revoked, setRevoked] = useState(false);

  const canSend = group?.settings?.sendMessages !== "admins" || ["owner", "admin"].includes(group?.membership?.role);
  const lastMessage = messages[messages.length - 1];

  const reconcilePending = useCallback((serverMessages) => {
    const pending = pendingRef.current.filter((pendingMessage) => !serverMessages.some((message) => message.clientId === pendingMessage.clientId || messageId(message) === messageId(pendingMessage)));
    pendingRef.current = pending;
    setMessages([...serverMessages, ...pending]);
    void savePendingGroupMessages(normalizedGroupId, pending).catch(() => {});
  }, [normalizedGroupId]);

  useEffect(() => {
    let active = true;
    Promise.all([getUserId(), getGroupDraft(normalizedGroupId), getPendingGroupMessages(normalizedGroupId)])
      .then(([userId, draft, pending]) => {
        if (!active) return;
        setMyUserId(userId ? String(userId) : null);
        setInput(draft || "");
        const safePending = Array.isArray(pending) ? pending.map((item) => ({ ...item, localStatus: "failed" })) : [];
        pendingRef.current = safePending;
        setMessages(safePending);
      })
      .catch((requestError) => { if (active) setError(requestError.message || "Could not restore group chat."); });
    return () => { active = false; };
  }, [normalizedGroupId]);

  useEffect(() => {
    if (!normalizedGroupId) return undefined;
    let active = true;
    const subscriptions = [];
    const load = async () => {
      try {
        const response = await getGroup(normalizedGroupId);
        if (!active) return;
        setGroup(response.group);
        const userId = await getUserId();
        if (!userId) throw new Error("Sign in again to open this group.");
        setMyUserId(String(userId));
        initGroupSocket(userId);
        subscriptions.push(subscribeGroupEvent("group:connection", ({ status }) => setConnected(status === "connected")));
        subscriptions.push(subscribeGroupEvent("group:message:new", (message) => {
          if (String(message?.group) !== normalizedGroupId || !active) return;
          setMessages((current) => upsertMessage(current, message));
          if (senderIdFor(message) !== String(userId)) void markGroupRead(normalizedGroupId, message._id).catch(() => {});
          setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
        }));
        subscriptions.push(subscribeGroupEvent("group:message:deleted", (message) => {
          if (String(message?.group) === normalizedGroupId) setMessages((current) => upsertMessage(current, message));
        }));
        subscriptions.push(subscribeGroupEvent("group:typing:update", (payload) => {
          if (String(payload?.groupId) !== normalizedGroupId || String(payload?.userId) === String(userId)) return;
          setTypingUser(payload?.isTyping ? payload.userId : null);
        }));
        subscriptions.push(subscribeGroupEvent("group:read:update", (payload) => {
          if (String(payload?.messageId) !== String(lastMessage?._id)) return;
          setMessages((current) => current.map((message) => messageId(message) === String(payload.messageId) ? { ...message, readBy: [...(message.readBy || []), { user: payload.userId, readAt: payload.readAt }] } : message));
        }));
        subscriptions.push(subscribeGroupEvent("group:message:reaction:update", (payload) => {
          setMessages((current) => current.map((message) => messageId(message) === String(payload?.messageId) ? { ...message, reactions: payload.reactions } : message));
        }));
        subscriptions.push(subscribeGroupEvent("group:access:revoked", (payload) => {
          if (String(payload?.groupId) === normalizedGroupId) setRevoked(true);
        }));
        subscriptions.push(subscribeGroupEvent("group:error", (payload) => {
          if (payload?.code === "NOT_A_MEMBER" || payload?.code === "SEND_FORBIDDEN") setError(payload.message);
        }));
        await joinGroupSocket(normalizedGroupId);
        const history = await loadGroupHistory(normalizedGroupId, { limit: 100 });
        if (!active) return;
        reconcilePending(Array.isArray(history.messages) ? history.messages : []);
        setConnected(true);
        setError("");
        if (history.messages?.length) {
          const last = history.messages[history.messages.length - 1];
          if (senderIdFor(last) !== String(userId)) void markGroupRead(normalizedGroupId, last._id).catch(() => {});
        }
      } catch (requestError) {
        if (!active) return;
        if (["NOT_A_MEMBER", "GROUP_NOT_FOUND", "MEMBERSHIP_BLOCKED"].includes(requestError.code) || requestError.status === 403 || requestError.status === 404) setRevoked(true);
        else setError(requestError.message || "Could not load this group.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    setActiveNotificationChat(normalizedGroupId);
    return () => {
      active = false;
      subscriptions.forEach((unsubscribe) => unsubscribe?.());
      clearTimeout(typingTimeout.current);
      void saveGroupDraft(normalizedGroupId, input);
      setActiveNotificationChat(null);
      disconnectGroupSocket();
    };
  // input is intentionally read at cleanup time for the draft; socket setup depends only on groupId.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedGroupId, reconcilePending]);

  const send = async () => {
    const text = input.trim();
    if (!text || !canSend || !myUserId || !connected) return;
    const clientId = clientIdFor();
    const optimistic = { localId: clientId, clientId, group: normalizedGroupId, sender: { _id: myUserId }, text, type: "text", createdAt: new Date().toISOString(), localStatus: "sending", reactions: [], readBy: [] };
    const pending = [...pendingRef.current, optimistic];
    pendingRef.current = pending;
    setMessages((current) => upsertMessage(current, optimistic));
    setInput("");
    void clearGroupDraft(normalizedGroupId);
    await savePendingGroupMessages(normalizedGroupId, pending);
    try {
      const response = await sendGroupMessage({ groupId: normalizedGroupId, clientId, text });
      pendingRef.current = pendingRef.current.filter((item) => item.clientId !== clientId);
      await savePendingGroupMessages(normalizedGroupId, pendingRef.current);
      setMessages((current) => upsertMessage(current.filter((item) => item.clientId !== clientId), response.message));
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    } catch (sendError) {
      pendingRef.current = pendingRef.current.map((item) => item.clientId === clientId ? { ...item, localStatus: "failed" } : item);
      setMessages((current) => current.map((item) => item.clientId === clientId ? { ...item, localStatus: "failed" } : item));
      await savePendingGroupMessages(normalizedGroupId, pendingRef.current);
      Alert.alert("Message not sent", sendError.message || "Please try again.");
    }
  };

  const retry = async (message) => {
    if (!message?.clientId) return;
    setInput(message.text || "");
    pendingRef.current = pendingRef.current.filter((item) => item.clientId !== message.clientId);
    setMessages((current) => current.filter((item) => item.clientId !== message.clientId));
    await send();
  };

  const handleInput = (value) => {
    setInput(value);
    setGroupTyping(normalizedGroupId, Boolean(value.trim()));
    clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => setGroupTyping(normalizedGroupId, false), 1500);
    void saveGroupDraft(normalizedGroupId, value);
  };

  const onDelete = async (message) => {
    try {
      const response = await deleteGroupMessage(normalizedGroupId, message._id);
      setMessages((current) => upsertMessage(current, response.message));
    } catch (requestError) { Alert.alert("Could not delete message", requestError.message); }
  };

  const sendAttachment = async (attachments, caption = "") => {
    if (!canSend || !myUserId || !connected) return;
    const clientId = clientIdFor();
    const type = attachments.length === 1 && attachments[0].resourceType === "image"
      ? "image"
      : attachments.length === 1 && attachments[0].resourceType === "video"
        ? "video"
        : "document";
    const optimistic = { localId: clientId, clientId, group: normalizedGroupId, sender: { _id: myUserId }, text: caption, type, attachments, createdAt: new Date().toISOString(), localStatus: "sending", reactions: [], readBy: [] };
    setMessages((current) => upsertMessage(current, optimistic));
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    try {
      const response = await sendGroupMessage({ groupId: normalizedGroupId, clientId, text: caption, attachments });
      setMessages((current) => upsertMessage(current.filter((item) => item.clientId !== clientId), response.message));
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    } catch (sendError) {
      setMessages((current) => current.map((item) => item.clientId === clientId ? { ...item, localStatus: "failed" } : item));
      Alert.alert("Message not sent", sendError.message || "Please try again.");
    }
  };

  const uploadAndSendAttachments = async (files) => {
    if (!canSend || !myUserId || !connected) {
      Alert.alert("Group unavailable", "Connect to the group before sending files.");
      return;
    }
    setSendingAttachment(true);
    setAttachmentMenuVisible(false);
    try {
      const attachments = [];
      for (const file of files) {
        const response = await uploadGroupAttachment(normalizedGroupId, file);
        if (!response?.attachment) {
          throw new Error("The server did not return the uploaded attachment.");
        }
        attachments.push(response.attachment);
      }
      await sendAttachment(attachments);
    } catch (uploadError) {
      Alert.alert("Could not send files", uploadError.message || "Try again.");
    } finally {
      setSendingAttachment(false);
    }
  };

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert("Permission needed", "Allow photo access to share pictures."); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      allowsMultipleSelection: true,
      selectionLimit: 0,
      quality: 0.7,
    });
    if (result.canceled || !result.assets?.length) return;
    const files = result.assets.map((asset) => {
      const isVideo = asset.type === "video" || (asset.mimeType || "").startsWith("video/");
      return {
        uri: asset.uri,
        name: asset.fileName || (isVideo ? "video.mp4" : "photo.jpg"),
        type: asset.mimeType || (isVideo ? "video/mp4" : "image/jpeg"),
      };
    });
    await uploadAndSendAttachments(files);
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: true,
    });
    if (result.canceled || !result.assets?.length) return;
    const files = result.assets.map((asset) => ({
      uri: asset.uri,
      name: asset.name || "document",
      type: asset.mimeType || "application/octet-stream",
    }));
    await uploadAndSendAttachments(files);
  };

  const onReact = async (message, emoji) => {
    try {
      const response = await reactToGroupMessage(normalizedGroupId, message._id, emoji);
      setMessages((current) => current.map((item) => messageId(item) === String(message._id) ? { ...item, reactions: response.reactions } : item));
    } catch (requestError) { Alert.alert("Could not update reaction", requestError.message); }
  };

  const rows = useMemo(() => messages.map((message, index) => ({ message, showSender: index === 0 || senderIdFor(messages[index - 1]) !== senderIdFor(message) })), [messages]);
  if (revoked) return <GroupAccessState onBack={() => router.replace("/(drawer)/(tabs)/home")} />;
  if (loading) return <View style={styles.loading}><ActivityIndicator color={ChatTokens.primary} size="large" /></View>;
  if (!group) return <GroupAccessState title="Could not open group" message={error || "Try again from Chats."} onBack={() => router.replace("/(drawer)/(tabs)/home")} />;

  return (
    <View style={styles.container}>
      <GroupScreenHeader avatarUri={group.picture?.url} title={group.name} subtitle={typingUser ? "Typing…" : formatGroupMemberCount(group.memberCount)} onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} onPressIdentity={() => router.push({ pathname: "/(drawer)/(tabs)/groups/[groupId]/info", params: { groupId: normalizedGroupId } })} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <FlatList ref={listRef} contentContainerStyle={styles.listContent} data={rows} keyExtractor={({ message }) => messageId(message) || message.clientId} ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyTitle}>No messages yet</Text><Text style={styles.emptyText}>Start the group conversation.</Text></View>} renderItem={({ item }) => item.message.type === "system" ? <GroupSystemEvent message={item.message} /> : <GroupMessageBubble isMine={senderIdFor(item.message) === String(myUserId)} message={item.message} onDelete={onDelete} onReact={onReact} showSender={item.showSender} />} onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })} />
        {!canSend ? <View style={styles.restricted}><Text style={styles.restrictedText}>Only administrators can send messages in this group</Text></View> : <ChatComposer attachmentMenuVisible={attachmentMenuVisible} attachmentsDisabled={sendingAttachment} onChangeText={handleInput} onPickDocument={pickDocument} onPickImage={pickImage} onSend={send} onToggleAttachments={() => setAttachmentMenuVisible((visible) => !visible)} value={input} disabled={!connected || Boolean(error)} />}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: ChatTokens.background, flex: 1 },
  flex: { flex: 1 },
  loading: { alignItems: "center", backgroundColor: ChatTokens.background, flex: 1, justifyContent: "center" },
  listContent: { flexGrow: 1, paddingBottom: 12, paddingTop: 10 },
  empty: { alignItems: "center", flex: 1, justifyContent: "center", padding: 24 },
  emptyTitle: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 17, fontWeight: "700" },
  emptyText: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14, marginTop: 6 },
  error: { backgroundColor: ChatTokens.surface, color: ChatTokens.danger, fontFamily: Fonts?.sans, fontSize: 13, paddingHorizontal: ChatTokens.pageHorizontal, paddingVertical: 8, textAlign: "center" },
  restricted: { alignItems: "center", backgroundColor: ChatTokens.surface, borderTopColor: ChatTokens.border, borderTopWidth: StyleSheet.hairlineWidth, minHeight: ChatTokens.controlHeight, justifyContent: "center", paddingHorizontal: 16 },
  restrictedText: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, textAlign: "center" },
});


