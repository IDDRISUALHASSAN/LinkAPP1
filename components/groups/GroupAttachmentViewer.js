import * as FileSystem from "expo-file-system";
import * as WebBrowser from "expo-web-browser";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { ActivityIndicator, Alert, Image, Platform, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";
import { Download, FileText } from "lucide-react-native";
import { ChatTokens } from "../../constants/theme";
import { getGroupAttachmentDownloadUrl, getGroupAttachmentPreviewUrl } from "../../services/groups";
import { getPlayableVideoUrl } from "../../services/media";
import { useEffect, useState } from "react";

const getSafeFileName = (uri, fileName) => {
  const fallbackName = uri?.split("/").pop()?.split("?")[0] || "download";
  return (fileName || fallbackName).replace(/[\\/:*?"<>|]/g, "_");
};

const formatFileSize = (bytes) => {
  const size = Number(bytes);
  if (!size || size <= 0) return "";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
};

const triggerBrowserDownload = (href, name) => {
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
};

async function getSignedDownload(groupId, messageId, index, fallbackName) {
  const response = await getGroupAttachmentDownloadUrl(groupId, messageId, index);
  const url = response?.downloadUrl;
  if (!url) throw new Error("The server did not return a download URL.");
  return { url, fileName: response.fileName || fallbackName || "download" };
}

export async function downloadGroupFile(groupId, messageId, index, fallbackName) {
  try {
    const attachment = await getSignedDownload(groupId, messageId, index, fallbackName);
    const name = getSafeFileName(attachment.url, attachment.fileName);
    if (Platform.OS === "web") {
      triggerBrowserDownload(attachment.url, name);
      return;
    }
    const downloaded = await FileSystem.File.downloadFileAsync(
      attachment.url,
      new FileSystem.File(FileSystem.Paths.document, name),
      { idempotent: true },
    );
    if (downloaded?.uri) Alert.alert("Download complete", `${name} saved to your device.`);
  } catch (error) {
    Alert.alert("Download failed", error?.message || "Could not download file.");
  }
}

export async function openGroupDocument(groupId, messageId, index, fallbackName) {
  try {
    const attachment = await getSignedDownload(groupId, messageId, index, fallbackName);
    if (Platform.OS === "web") {
      const popup = window.open(attachment.url, "_blank", "noopener,noreferrer");
      if (!popup) Alert.alert("Could not open document", "Allow pop-ups and try again.");
      return;
    }
    await WebBrowser.openBrowserAsync(attachment.url);
  } catch (error) {
    Alert.alert("Could not open document", error?.message || "Try downloading the file.");
  }
}

function GroupVideoPlayer({ uri, style }) {
  const playableUri = getPlayableVideoUrl(uri);
  const player = useVideoPlayer(playableUri ? { uri: playableUri } : null);
  return <View style={[style, styles.videoContainer]}><VideoView contentFit="contain" nativeControls player={player} playsInline style={[StyleSheet.absoluteFill, Platform.OS === "web" && styles.webVideoContent]} /></View>;
}

function GroupAudioPlayer({ uri }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  return <TouchableOpacity accessibilityRole="button" onPress={() => status.playing ? player.pause() : player.play()} style={styles.audioButton}><Text style={styles.audioText}>{status.playing ? "Pause audio" : "Play audio"}</Text></TouchableOpacity>;
}

function AttachmentItem({ groupId, messageId, attachment, index, onPreviewImage }) {
  const { width: windowWidth } = useWindowDimensions();
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewError, setPreviewError] = useState("");
  const kind = attachment?.mimeType?.startsWith("image/") ? "image" : attachment?.mimeType?.startsWith("video/") ? "video" : attachment?.mimeType?.startsWith("audio/") ? "audio" : attachment?.resourceType === "video" ? "video" : attachment?.resourceType === "image" ? "image" : "document";
  const name = attachment?.name || (kind === "video" ? "Video" : kind === "image" ? "Photo" : kind === "audio" ? "Audio" : "Document");
  const size = formatFileSize(attachment?.size);

  useEffect(() => {
    let active = true;
    if (kind === "document") return undefined;
    const previewRequest = kind === "audio"
      ? getGroupAttachmentDownloadUrl(groupId, messageId, index)
      : getGroupAttachmentPreviewUrl(groupId, messageId, index);
    previewRequest
      .then((response) => { if (active) setPreviewUrl(response.previewUrl || response.downloadUrl); })
      .catch((error) => { if (active) setPreviewError(error.message || "Preview unavailable"); });
    return () => { active = false; };
  }, [groupId, messageId, index, kind]);

  if (kind === "image") return <View style={styles.filePreview}>{previewUrl ? <TouchableOpacity accessibilityLabel={`Preview ${name}`} onPress={() => onPreviewImage?.(previewUrl)}><Image resizeMode="cover" source={{ uri: previewUrl }} style={styles.fileImage} /></TouchableOpacity> : <View style={styles.previewLoading}>{previewError ? <Text style={styles.previewError}>{previewError}</Text> : <ActivityIndicator color={ChatTokens.primary} />}</View>}<FileMeta name={name} size={size} /><DownloadButton groupId={groupId} messageId={messageId} index={index} fileName={name} /></View>;

  if (kind === "video") {
    const previewWidth = Math.min(windowWidth * 0.7, 560);
    return <View style={styles.filePreview}>{previewUrl ? <GroupVideoPlayer uri={previewUrl} style={Platform.OS === "web" ? { ...styles.fileVideo, height: previewWidth * 0.75, width: previewWidth } : styles.fileVideo} /> : <View style={styles.previewLoading}>{previewError ? <Text style={styles.previewError}>{previewError}</Text> : <ActivityIndicator color={ChatTokens.primary} />}</View>}<FileMeta name={name} size={size} /><DownloadButton groupId={groupId} messageId={messageId} index={index} fileName={name} /></View>;
  }

  if (kind === "audio") return <View style={styles.filePreview}>{previewUrl ? <GroupAudioPlayer uri={previewUrl} /> : <View style={styles.previewLoading}><ActivityIndicator color={ChatTokens.primary} /></View>}<FileMeta name={name} size={size} /><DownloadButton groupId={groupId} messageId={messageId} index={index} fileName={name} /></View>;

  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Open ${name}`} onPress={() => openGroupDocument(groupId, messageId, index, name)} style={styles.fileBox}><View style={styles.fileBoxRow}><FileText color={ChatTokens.primary} size={22} /><View style={styles.fileCopy}><Text numberOfLines={1} style={styles.fileText}>{name}</Text>{size ? <Text style={styles.fileSizeText}>{size}</Text> : null}</View><Download color={ChatTokens.muted} size={17} /></View></TouchableOpacity>;
}

function DownloadButton({ groupId, messageId, index, fileName }) {
  return <TouchableOpacity accessibilityLabel={`Download ${fileName}`} onPress={() => downloadGroupFile(groupId, messageId, index, fileName)} style={styles.downloadBtn}><Download color={ChatTokens.muted} size={18} /></TouchableOpacity>;
}

function FileMeta({ name, size }) {
  return <View style={styles.fileInfoRow}><Text numberOfLines={1} style={styles.fileText}>{name}</Text>{size ? <Text style={styles.fileSizeText}>{size}</Text> : null}</View>;
}

export default function GroupAttachmentViewer({ message, onPreviewImage }) {
  const attachments = Array.isArray(message?.attachments) ? message.attachments : [];
  const groupId = String(message?.group?._id || message?.group || "");
  const messageId = String(message?._id || "");
  if (!attachments.length || !groupId || !messageId) return null;
  return <>{attachments.map((attachment, index) => <AttachmentItem key={`${messageId}-${index}`} attachment={attachment} groupId={groupId} index={index} messageId={messageId} onPreviewImage={onPreviewImage} />)}</>;
}

const styles = StyleSheet.create({
  filePreview: { marginTop: 6, maxWidth: 260 },
  fileImage: { borderRadius: 12, height: 180, width: 240 },
  fileVideo: { backgroundColor: "#101412", borderRadius: 8, height: 200, width: 260 },
  videoContainer: { alignItems: "center", justifyContent: "center", overflow: "hidden", position: "relative" },
  webVideoContent: { objectPosition: "center center" },
  previewLoading: { alignItems: "center", backgroundColor: ChatTokens.background, borderRadius: 8, height: 120, justifyContent: "center", padding: 12, width: 240 },
  previewError: { color: ChatTokens.muted, fontSize: 12, textAlign: "center" },
  audioButton: { alignItems: "center", backgroundColor: ChatTokens.outgoingSurface, borderColor: ChatTokens.border, borderRadius: 8, borderWidth: 1, minHeight: 48, justifyContent: "center", paddingHorizontal: 14 },
  audioText: { color: ChatTokens.text, fontSize: 14, fontWeight: "600" },
  fileBox: { backgroundColor: ChatTokens.surface, borderColor: ChatTokens.border, borderRadius: 8, borderWidth: 1, marginTop: 6, minWidth: 210, padding: 12 },
  fileBoxRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  fileCopy: { flex: 1 },
  fileInfoRow: { alignItems: "center", flexDirection: "row", marginTop: 8 },
  fileText: { color: ChatTokens.text, flex: 1, fontSize: 14, fontWeight: "600" },
  fileSizeText: { color: ChatTokens.muted, fontSize: 12, marginLeft: 8 },
  downloadBtn: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.92)", borderColor: ChatTokens.border, borderRadius: 18, borderWidth: 1, height: 36, justifyContent: "center", position: "absolute", right: 6, top: 6, width: 36 },
});
