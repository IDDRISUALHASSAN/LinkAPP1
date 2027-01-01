// Staged copy — see GroupAttachmentViewer.js notes. Copied to the LinkAPP1 app
// folder after edits (this workspace can only write inside the backend folder).
import { useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { FileText } from "lucide-react-native";
import { VideoView, useVideoPlayer } from "expo-video";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import ChatComposer from "../../../../../components/chat/ChatComposer";
import GroupAccessState from "../../../../../components/groups/GroupAccessState";
import GroupMessageBubble from "../../../../../components/groups/GroupMessageBubble";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import GroupSystemEvent from "../../../../../components/groups/GroupSystemEvent";
import { getGroup, uploadGroupAttachment } from "../../../../../services/groups";
import {
  clearGroupDraft,
  getGroupDraft,
  saveGroupDraft,
} from "../../../../../services/groupDrafts";
import {
  getPendingGroupMessages,
  savePendingGroupMessages,
} from "../../../../../services/groupOutbox";
import { formatGroupMemberCount } from "../../../../../services/groupFormatters";
import { getUserId } from "../../../../../services/api";
import { setActiveNotificationChat } from "../../../../../services/notifications";
import {
  disconnectGroupSocket,
  deleteGroupMessage,
  initGroupSocket,
  joinGroupSocket,
  loadGroupHistory,
  markGroupRead,
  reactToGroupMessage,
  sendGroupMessage,
  setGroupTyping,
  subscribeGroupEvent,
} from "../../../../../services/groupSocket";
const messageId = (message) => String(message?._id || "");
const clientIdFor = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const senderIdFor = (message) =>
  String(message?.sender?._id || message?.sender || "");

const guessMimeTypeFromName = (name) => {
  const extension = String(name || "").split(".").pop()?.toLowerCase();
  const types = {
    pdf: "application/pdf",
    txt: "text/plain",
    csv: "text/csv",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    zip: "application/zip",
    rar: "application/x-rar-compressed",
    "7z": "application/x-7z-compressed",
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    wav: "audio/wav",
    ogg: "audio/ogg",
    mp4: "video/mp4",
    mov: "video/quicktime",
    webm: "video/webm",
    mkv: "video/x-matroska",
  };
  return types[extension] || "application/octet-stream";
};

async function getLocalPath(uri, fileName) {
  if (!String(uri || "").startsWith("content://")) return uri;
  const extension = String(fileName || "file").split(".").pop() || "tmp";
  const target = new FileSystem.File(FileSystem.Paths.cache, `${Date.now()}.${extension}`);
  await new FileSystem.File(uri).copy(target);
  return target.uri;
}

function LocalVideoPreview({ uri }) {
  const player = useVideoPlayer(uri ? { uri } : null);
  return <VideoView contentFit="contain" nativeControls player={player} style={styles.previewVideo} />;
}

function upsertMessage(items, incoming) {
  if (!incoming) return items;
  const index = items.findIndex(
    (item) =>
      (incoming._id && messageId(item) === messageId(incoming)) ||
      (incoming.clientId && item.clientId === incoming.clientId),
  );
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
  const uploadCancelRef = useRef(null);
  const [previewFiles, setPreviewFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [group, setGroup] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [myUserId, setMyUserId] = useState(null);
  const [typingUser, setTypingUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [sendingAttachment, setSendingAttachment] = useState(false);
  const [attachmentMenuVisible, setAttachmentMenuVisible] = useState(false);
  const [imageModal, setImageModal] = useState({ visible: false, uri: null });
  const [error, setError] = useState("");
  const [revoked, setRevoked] = useState(false);
  const canSend =
    group?.settings?.sendMessages !== "admins" ||
    ["owner", "admin"].includes(group?.membership?.role);
  const lastMessage = messages[messages.length - 1];
  const reconcilePending = useCallback(
    (serverMessages) => {
      const pending = pendingRef.current.filter(
        (pendingMessage) =>
          !serverMessages.some(
            (message) =>
              message.clientId === pendingMessage.clientId ||
              messageId(message) === messageId(pendingMessage),
          ),
      );
      pendingRef.current = pending;
      setMessages([...serverMessages, ...pending]);
      void savePendingGroupMessages(normalizedGroupId, pending).catch(() => {});
    },
    [normalizedGroupId],
  );
  useEffect(() => {
    let active = true;
    Promise.all([
      getUserId(),
      getGroupDraft(normalizedGroupId),
      getPendingGroupMessages(normalizedGroupId),
    ])
      .then(([userId, draft, pending]) => {
        if (!active) return;
        setMyUserId(userId ? String(userId) : null);
        setInput(draft || "");
        const safePending = Array.isArray(pending)
          ? pending.map((item) => ({ ...item, localStatus: "failed" }))
          : [];
        pendingRef.current = safePending;
        setMessages(safePending);
      })
      .catch((requestError) => {
        if (active)
          setError(requestError.message || "Could not restore group chat.");
      });
    return () => {
      active = false;
    };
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
        subscriptions.push(
          subscribeGroupEvent("group:connection", ({ status }) =>
            setConnected(status === "connected"),
          ),
        );
        subscriptions.push(
          subscribeGroupEvent("group:message:new", (message) => {
            if (String(message?.group) !== normalizedGroupId || !active) return;
            setMessages((current) => upsertMessage(current, message));
            if (senderIdFor(message) !== String(userId))
              void markGroupRead(normalizedGroupId, message._id).catch(
                () => {},
              );
            setTimeout(
              () => listRef.current?.scrollToEnd({ animated: true }),
              80,
            );
          }),
        );
        subscriptions.push(
          subscribeGroupEvent("group:message:deleted", (message) => {
            if (String(message?.group) === normalizedGroupId)
              setMessages((current) => upsertMessage(current, message));
          }),
        );
        subscriptions.push(
          subscribeGroupEvent("group:typing:update", (payload) => {
            if (
              String(payload?.groupId) !== normalizedGroupId ||
              String(payload?.userId) === String(userId)
            )
              return;
            setTypingUser(payload?.isTyping ? payload.userId : null);
          }),
        );
        subscriptions.push(
          subscribeGroupEvent("group:read:update", (payload) => {
            if (String(payload?.messageId) !== String(lastMessage?._id)) return;
            setMessages((current) =>
              current.map((message) =>
                messageId(message) === String(payload.messageId)
                  ? {
                      ...message,
                      readBy: [
                        ...(message.readBy || []),
                        { user: payload.userId, readAt: payload.readAt },
                      ],
                    }
                  : message,
              ),
            );
          }),
        );
        subscriptions.push(
          subscribeGroupEvent("group:message:reaction:update", (payload) => {
            setMessages((current) =>
              current.map((message) =>
                messageId(message) === String(payload?.messageId)
                  ? { ...message, reactions: payload.reactions }
                  : message,
              ),
            );
          }),
        );
        subscriptions.push(
          subscribeGroupEvent("group:access:revoked", (payload) => {
            if (String(payload?.groupId) === normalizedGroupId)
              setRevoked(true);
          }),
        );
        subscriptions.push(
          subscribeGroupEvent("group:error", (payload) => {
            if (
              payload?.code === "NOT_A_MEMBER" ||
              payload?.code === "SEND_FORBIDDEN"
            )
              setError(payload.message);
          }),
        );
        await joinGroupSocket(normalizedGroupId);
        const history = await loadGroupHistory(normalizedGroupId, {
          limit: 100,
        });
        if (!active) return;
        reconcilePending(
          Array.isArray(history.messages) ? history.messages : [],
        );
        setConnected(true);
        setError("");
        if (history.messages?.length) {
          const last = history.messages[history.messages.length - 1];
          if (senderIdFor(last) !== String(userId))
            void markGroupRead(normalizedGroupId, last._id).catch(() => {});
        }
      } catch (requestError) {
        if (!active) return;
        if (
          ["NOT_A_MEMBER", "GROUP_NOT_FOUND", "MEMBERSHIP_BLOCKED"].includes(
            requestError.code,
          ) ||
          requestError.status === 403 ||
          requestError.status === 404
        )
          setRevoked(true);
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
    const optimistic = {
      localId: clientId,
      clientId,
      group: normalizedGroupId,
      sender: { _id: myUserId },
      text,
      type: "text",
      createdAt: new Date().toISOString(),
      localStatus: "sending",
      reactions: [],
      readBy: [],
    };
    const pending = [...pendingRef.current, optimistic];
    pendingRef.current = pending;
    setMessages((current) => upsertMessage(current, optimistic));
    setInput("");
    void clearGroupDraft(normalizedGroupId);
    await savePendingGroupMessages(normalizedGroupId, pending);
    try {
      const response = await sendGroupMessage({
        groupId: normalizedGroupId,
        clientId,
        text,
      });
      pendingRef.current = pendingRef.current.filter(
        (item) => item.clientId !== clientId,
      );
      await savePendingGroupMessages(normalizedGroupId, pendingRef.current);
      setMessages((current) =>
        upsertMessage(
          current.filter((item) => item.clientId !== clientId),
          response.message,
        ),
      );
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    } catch (sendError) {
      pendingRef.current = pendingRef.current.map((item) =>
        item.clientId === clientId ? { ...item, localStatus: "failed" } : item,
      );
      setMessages((current) =>
        current.map((item) =>
          item.clientId === clientId
            ? { ...item, localStatus: "failed" }
            : item,
        ),
      );
      await savePendingGroupMessages(normalizedGroupId, pendingRef.current);
      Alert.alert("Message not sent", sendError.message || "Please try again.");
    }
  };
  const handleInput = (value) => {
    setInput(value);
    setGroupTyping(normalizedGroupId, Boolean(value.trim()));
    clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(
      () => setGroupTyping(normalizedGroupId, false),
      1500,
    );
    void saveGroupDraft(normalizedGroupId, value);
  };
  const onDelete = async (message) => {
    try {
      const response = await deleteGroupMessage(normalizedGroupId, message._id);
      setMessages((current) => upsertMessage(current, response.message));
    } catch (requestError) {
      Alert.alert("Could not delete message", requestError.message);
    }
  };
  const sendAttachment = async (attachment, caption = "", existingMessage = null) => {
    if (!canSend || !myUserId || !connected || !attachment) return;
    const clientId = existingMessage?.clientId || clientIdFor();
    const type = attachment.resourceType === "video" ? "video" : attachment.resourceType === "image" ? "image" : attachment.mimeType?.startsWith("audio/") ? "audio" : "document";
    const optimistic = existingMessage || {
      localId: clientId,
      clientId,
      group: normalizedGroupId,
      sender: { _id: myUserId },
      text: caption || `📎 ${attachment.name || "file"}`,
      type,
      attachments: [attachment],
      createdAt: new Date().toISOString(),
      localStatus: "sending",
      reactions: [],
      readBy: [],
    };
    const pending = pendingRef.current.some((item) => item.clientId === clientId)
      ? pendingRef.current.map((item) => item.clientId === clientId ? { ...optimistic, localStatus: "sending" } : item)
      : [...pendingRef.current, optimistic];
    pendingRef.current = pending;
    setMessages((current) => upsertMessage(current, { ...optimistic, localStatus: "sending" }));
    await savePendingGroupMessages(normalizedGroupId, pending);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    try {
      const response = await sendGroupMessage({ groupId: normalizedGroupId, clientId, text: caption || `📎 ${attachment.name || "file"}`, type, attachments: [attachment] });
      const remaining = pendingRef.current.filter((item) => item.clientId !== clientId);
      pendingRef.current = remaining;
      await savePendingGroupMessages(normalizedGroupId, remaining);
      setMessages((current) => upsertMessage(current.filter((item) => item.clientId !== clientId), response.message));
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    } catch (sendError) {
      const failed = pendingRef.current.map((item) => item.clientId === clientId ? { ...item, localStatus: "failed" } : item);
      pendingRef.current = failed;
      setMessages((current) => current.map((item) => item.clientId === clientId ? { ...item, localStatus: "failed" } : item));
      await savePendingGroupMessages(normalizedGroupId, failed);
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
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        const response = await uploadGroupAttachment(normalizedGroupId, file, (progress) => setUploadProgress((index * 100 + progress) / files.length), uploadCancelRef);
        if (!response?.attachment) throw new Error("The server did not return the uploaded attachment.");
        await sendAttachment(response.attachment);
      }
      setPreviewFiles([]);
    } catch (uploadError) {
      if (uploadError?.code === "UPLOAD_ABORTED") Alert.alert("Upload cancelled", "The file was not sent.");
      else Alert.alert("Could not send files", uploadError.message || "Try again.");
    } finally {
      setSendingAttachment(false);
      setUploadProgress(0);
      uploadCancelRef.current = null;
    }
  };

  const sendSelectedFiles = () => uploadAndSendAttachments(previewFiles);

  const retryAttachment = (message) => {
    const attachment = message?.attachments?.[0];
    if (attachment) void sendAttachment(attachment, message.text, message);
  };
  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission needed", "Allow photo access to share pictures.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      allowsMultipleSelection: true,
      selectionLimit: 0,
      quality: 0.7,
    });
    if (result.canceled || !result.assets?.length) return;
    const files = await Promise.all(result.assets.map(async (asset) => {
      const isVideo = asset.type === "video" || (asset.mimeType || "").startsWith("video/");
      const name = asset.fileName || (isVideo ? "video.mp4" : "photo.jpg");
      return { uri: await getLocalPath(asset.uri, name), name, type: asset.mimeType || (isVideo ? "video/mp4" : "image/jpeg"), file: asset.file };
    }));
    setPreviewFiles((current) => [...current, ...files]);
  };
  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: true,
    });
    if (result.canceled || !result.assets?.length) return;
    const files = await Promise.all(result.assets.map(async (asset) => {
      const name = asset.name || "document";
      return { uri: await getLocalPath(asset.uri, name), name, type: asset.mimeType || guessMimeTypeFromName(name), file: asset.file };
    }));
    setPreviewFiles((current) => [...current, ...files]);
  };
  const onReact = async (message, emoji) => {
    try {
      const response = await reactToGroupMessage(
        normalizedGroupId,
        message._id,
        emoji,
      );
      setMessages((current) =>
        current.map((item) =>
          messageId(item) === String(message._id)
            ? { ...item, reactions: response.reactions }
            : item,
        ),
      );
    } catch (requestError) {
      Alert.alert("Could not update reaction", requestError.message);
    }
  };
  const rows = useMemo(
    () =>
      messages.map((message, index) => ({
        message,
        showSender:
          index === 0 ||
          senderIdFor(messages[index - 1]) !== senderIdFor(message),
      })),
    [messages],
  );
  if (revoked)
    return (
      <GroupAccessState
        onBack={() => router.replace("/(drawer)/(tabs)/home")}
      />
    );
  if (loading)
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={ChatTokens.primary} size="large" />
      </View>
    );
  if (!group)
    return (
      <GroupAccessState
        title="Could not open group"
        message={error || "Try again from Chats."}
        onBack={() => router.replace("/(drawer)/(tabs)/home")}
      />
    );
  return (
    <View style={styles.container}>
      <GroupScreenHeader
        avatarUri={group.picture?.url}
        title={group.name}
        subtitle={
          typingUser ? "Typing…" : formatGroupMemberCount(group.memberCount)
        }
        onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")}
        onPressIdentity={() =>
          router.push({
            pathname: "/(drawer)/(tabs)/groups/[groupId]/info",
            params: { groupId: normalizedGroupId },
          })
        }
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <FlatList
          ref={listRef}
          contentContainerStyle={styles.listContent}
          data={rows}
          keyExtractor={({ message }) => messageId(message) || message.clientId}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No messages yet</Text>
              <Text style={styles.emptyText}>
                Start the group conversation.
              </Text>
            </View>
          }
          renderItem={({ item }) =>
            item.message.type === "system" ? (
              <GroupSystemEvent message={item.message} />
            ) : (
              <GroupMessageBubble
                isMine={senderIdFor(item.message) === String(myUserId)}
                message={item.message}
                onDelete={onDelete}
                onPreviewImage={(uri) => setImageModal({ visible: true, uri })}
                onReact={onReact}
                onRetry={retryAttachment}
                showSender={item.showSender}
              />
            )
          }
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: false })
          }
        />
        {!canSend ? (
          <View style={styles.restricted}>
            <Text style={styles.restrictedText}>
              Only administrators can send messages in this group
            </Text>
          </View>
        ) : (
          <ChatComposer
            attachmentMenuVisible={attachmentMenuVisible}
            attachmentsDisabled={sendingAttachment}
            onChangeText={handleInput}
            onPickDocument={pickDocument}
            onPickImage={pickImage}
            onSend={send}
            onToggleAttachments={() =>
              setAttachmentMenuVisible((visible) => !visible)
            }
            value={input}
            disabled={!connected || Boolean(error)}
          />
        )}
      </KeyboardAvoidingView>
      <Modal
        animationType="fade"
        transparent
        visible={previewFiles.length > 0}
        onRequestClose={() => {
          if (sendingAttachment) uploadCancelRef.current?.abort?.();
          setPreviewFiles([]);
        }}
      >
        <View style={styles.previewOverlay}>
          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle}>{previewFiles.length === 1 ? "Send file" : `Send ${previewFiles.length} files`}</Text>
              <Pressable accessibilityLabel="Close file preview" onPress={() => { if (sendingAttachment) uploadCancelRef.current?.abort?.(); setPreviewFiles([]); }}><Text style={styles.previewClose}>×</Text></Pressable>
            </View>
            {previewFiles[0]?.type?.startsWith("image/") ? <Image source={{ uri: previewFiles[0].uri }} resizeMode="cover" style={styles.previewImage} /> : previewFiles[0]?.type?.startsWith("video/") ? <LocalVideoPreview uri={previewFiles[0].uri} /> : <View style={styles.previewFileRow}><FileText color={ChatTokens.primary} size={48} /><Text numberOfLines={2} style={styles.previewFileName}>{previewFiles[0]?.name}</Text></View>}
            {previewFiles.length > 1 ? <Text style={styles.previewMore}>+ {previewFiles.length - 1} more files</Text> : null}
            {sendingAttachment ? <Text style={styles.previewProgress}>Uploading {Math.round(uploadProgress)}%</Text> : <View style={styles.previewButtons}><Pressable accessibilityRole="button" onPress={sendSelectedFiles} style={styles.sendPreviewButton}><Text style={styles.sendPreviewText}>Send {previewFiles.length === 1 ? "file" : "files"}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setPreviewFiles([])} style={styles.cancelPreviewButton}><Text style={styles.cancelPreviewText}>Cancel</Text></Pressable></View>}
          </View>
        </View>
      </Modal>
      <Modal
        visible={imageModal.visible}
        transparent
        onRequestClose={() => setImageModal({ visible: false, uri: null })}
      >
        <Pressable
          style={styles.zoomContainer}
          onPress={() => setImageModal({ visible: false, uri: null })}
        >
          <Image
            source={{ uri: imageModal.uri }}
            style={styles.zoomImage}
            resizeMode="contain"
          />
        </Pressable>
      </Modal>
    </View>
  );
}
const styles = StyleSheet.create({
  container: { backgroundColor: ChatTokens.background, flex: 1 },
  flex: { flex: 1 },
  loading: {
    alignItems: "center",
    backgroundColor: ChatTokens.background,
    flex: 1,
    justifyContent: "center",
  },
  listContent: { flexGrow: 1, paddingBottom: 12, paddingTop: 10 },
  empty: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  emptyTitle: {
    color: ChatTokens.text,
    fontFamily: Fonts?.sans,
    fontSize: 17,
    fontWeight: "700",
  },
  emptyText: {
    color: ChatTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 14,
    marginTop: 6,
  },
  error: {
    backgroundColor: ChatTokens.surface,
    color: ChatTokens.danger,
    fontFamily: Fonts?.sans,
    fontSize: 13,
    paddingHorizontal: ChatTokens.pageHorizontal,
    paddingVertical: 8,
    textAlign: "center",
  },
  restricted: {
    alignItems: "center",
    backgroundColor: ChatTokens.surface,
    borderTopColor: ChatTokens.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    minHeight: ChatTokens.controlHeight,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  restrictedText: {
    color: ChatTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 13,
    textAlign: "center",
  },
  previewOverlay: { alignItems: "center", backgroundColor: "rgba(17,24,28,0.46)", flex: 1, justifyContent: "center", padding: 24 },
  previewCard: { backgroundColor: ChatTokens.surface, borderRadius: 16, padding: 20, width: "100%" },
  previewHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: 16 },
  previewTitle: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 18, fontWeight: "700" },
  previewClose: { color: ChatTokens.text, fontSize: 28, lineHeight: 28, paddingHorizontal: 6 },
  previewImage: { borderRadius: 10, height: 240, width: "100%" },
  previewVideo: { backgroundColor: "#101412", borderRadius: 10, height: 240, width: "100%" },
  previewFileRow: { alignItems: "center", minHeight: 160, justifyContent: "center", padding: 16 },
  previewFileName: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 15, fontWeight: "600", marginTop: 12, textAlign: "center" },
  previewMore: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, marginTop: 12, textAlign: "center" },
  previewProgress: { color: ChatTokens.primary, fontFamily: Fonts?.sans, fontSize: 14, fontWeight: "700", marginTop: 20, textAlign: "center" },
  previewButtons: { flexDirection: "row", gap: 10, justifyContent: "center", marginTop: 20 },
  sendPreviewButton: { alignItems: "center", backgroundColor: ChatTokens.primary, borderRadius: ChatTokens.radiusControl, justifyContent: "center", minHeight: 44, paddingHorizontal: 18 },
  sendPreviewText: { color: "#FFFFFF", fontFamily: Fonts?.sans, fontWeight: "700" },
  cancelPreviewButton: { alignItems: "center", borderColor: ChatTokens.border, borderRadius: ChatTokens.radiusControl, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 18 },
  cancelPreviewText: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontWeight: "700" },
  zoomContainer: { alignItems: "center", backgroundColor: "rgba(0,0,0,0.95)", flex: 1, justifyContent: "center" },
  zoomImage: { borderRadius: 10, height: "100%", width: "100%" },
});
