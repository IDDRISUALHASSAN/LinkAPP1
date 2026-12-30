import { Copy, FileText, Heart, MoreHorizontal } from "lucide-react-native";
import { Alert, Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { ChatTokens, Fonts } from "../../constants/theme";
import GroupAvatar from "./GroupAvatar";
import { formatGroupMessageTime } from "../../services/groupFormatters";

const senderIdFor = (message) => String(message?.sender?._id || message?.sender || "");

export default function GroupMessageBubble({ message, isMine, showSender, onReact, onDelete }) {
  if (message?.deletedAt) {
    return <View style={[styles.bubble, isMine ? styles.mine : styles.theirs, styles.deleted]}><Text style={styles.deletedText}>Message deleted</Text></View>;
  }
  const sender = typeof message.sender === "object" ? message.sender : {};
  const attachments = Array.isArray(message?.attachments) ? message.attachments : [];
  const senderName = sender.name || sender.username || "Member";
  const reactions = Array.isArray(message.reactions) ? message.reactions : [];
  const openAttachment = (url) => {
    Linking.openURL(url).catch((error) =>
      Alert.alert("Could not open attachment", error.message || "Try again."),
    );
  };
  const openActions = () => {
    const actions = [
      { text: "Copy", onPress: () => Clipboard.setStringAsync(message.text || "") },
      { text: "React ❤️", onPress: () => onReact(message, "❤️") },
      { text: "React 😂", onPress: () => onReact(message, "😂") },
    ];
    if (isMine || onDelete) actions.push({ text: "Delete", style: "destructive", onPress: () => onDelete(message) });
    actions.push({ text: "Cancel", style: "cancel" });
    Alert.alert("Message actions", "", actions);
  };

  return (
    <View style={[styles.row, isMine && styles.rowMine]}>
      {!isMine && showSender ? <GroupAvatar uri={sender.profilePic} size={28} /> : !isMine ? <View style={styles.avatarSpacer} /> : null}
      <View style={[styles.messageColumn, isMine && styles.messageColumnMine]}>
        {!isMine && showSender ? <Text style={styles.senderName}>{senderName}</Text> : null}
        <Pressable onLongPress={openActions} style={[styles.bubble, isMine ? styles.mine : styles.theirs]}>
          {attachments.map((attachment, index) => {
            const url = typeof attachment?.url === "string" ? attachment.url : "";
            if (!url) return null;
            const kind = attachment.resourceType || message.type;
            const name = attachment.name || (kind === "video" ? "Video" : "Document");
            return kind === "image" ? (
              <Pressable
                key={`${url}-${index}`}
                onPress={() => openAttachment(url)}
                style={styles.mediaWrap}
              >
                <Image source={{ uri: url }} style={styles.media} resizeMode="cover" />
              </Pressable>
            ) : (
              <Pressable
                key={`${url}-${index}`}
                onPress={() => openAttachment(url)}
                style={[styles.fileRow, kind === "video" && styles.mediaWrap]}
              >
                {kind === "video" ? (
                  <Text style={styles.fileEmoji}>🎬</Text>
                ) : (
                  <FileText color={ChatTokens.primary} size={20} strokeWidth={2} />
                )}
                <Text style={styles.fileName} numberOfLines={1}>{name}</Text>
              </Pressable>
            );
          })}
          {message.text ? <Text style={styles.messageText}>{message.text}</Text> : null}
          <View style={styles.footer}>
            <Text style={styles.time}>{formatGroupMessageTime(message.createdAt || message.updatedAt)}</Text>
            {isMine && message.readBy?.length ? <Text style={styles.read}>Read</Text> : null}
          </View>
        </Pressable>
        {reactions.length ? <View style={styles.reactionRow}>{[...new Set(reactions.map((reaction) => reaction.emoji))].map((emoji) => <Pressable key={emoji} onPress={() => onReact(message, emoji)} style={styles.reaction}><Text>{emoji}</Text><Text style={styles.reactionCount}>{reactions.filter((reaction) => reaction.emoji === emoji).length}</Text></Pressable>)}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "flex-end", flexDirection: "row", marginBottom: 8, paddingHorizontal: ChatTokens.pageHorizontal },
  rowMine: { justifyContent: "flex-end" },
  avatarSpacer: { width: 28 },
  messageColumn: { marginLeft: 8, maxWidth: "78%" },
  messageColumnMine: { alignItems: "flex-end", marginLeft: 0 },
  senderName: { color: ChatTokens.primaryPressed, fontFamily: Fonts?.sans, fontSize: 12, fontWeight: "700", marginBottom: 3, marginLeft: 4 },
  bubble: { borderRadius: ChatTokens.bubbleRadius, padding: ChatTokens.bubblePadding },
  mediaWrap: { borderRadius: ChatTokens.bubbleRadius - 4, marginBottom: 5, overflow: "hidden" },
  media: { height: 200, width: 230 },
  fileRow: { alignItems: "center", backgroundColor: "rgba(0,0,0,0.04)", borderRadius: 10, flexDirection: "row", gap: 8, marginBottom: 5, paddingHorizontal: 10, paddingVertical: 10 },
  fileEmoji: { fontSize: 18 },
  fileName: { color: ChatTokens.text, flex: 1, fontFamily: Fonts?.sans, fontSize: 14, fontWeight: "600" },
  mine: { backgroundColor: ChatTokens.outgoingSurface, borderBottomRightRadius: ChatTokens.ownerCornerRadius },
  theirs: { backgroundColor: ChatTokens.incomingSurface, borderColor: ChatTokens.border, borderWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: ChatTokens.ownerCornerRadius },
  messageText: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 16, lineHeight: 22 },
  footer: { alignItems: "center", flexDirection: "row", justifyContent: "flex-end", marginTop: 5 },
  time: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 11 },
  read: { color: ChatTokens.primary, fontFamily: Fonts?.sans, fontSize: 10, fontWeight: "700", marginLeft: 6 },
  reactionRow: { flexDirection: "row", gap: 4, marginTop: -2 },
  reaction: { alignItems: "center", backgroundColor: ChatTokens.surface, borderColor: ChatTokens.border, borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 3, paddingHorizontal: 7, paddingVertical: 3 },
  reactionCount: { color: ChatTokens.muted, fontSize: 11 },
  deleted: { backgroundColor: "#F0F3F1", borderColor: ChatTokens.border, borderWidth: 1 },
  deletedText: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14, fontStyle: "italic" },
});
