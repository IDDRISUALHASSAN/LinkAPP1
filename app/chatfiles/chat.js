import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as Clipboard from "expo-clipboard";
import Constants from "expo-constants";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { VideoView, useVideoPlayer } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Dimensions,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { io } from "socket.io-client";
import {
  Heart,
  Download,
  Check,
  Copy,
  Send,
  Inbox,
  Eye,
  Image as ImageIcon,
  FileText,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react-native";
import ChatComposer from "../../components/chat/ChatComposer";
import ChatHeader from "../../components/chat/ChatHeader";
import { ChatTokens } from "../../constants/theme";
import { setActiveNotificationChat } from "../../services/notifications";
import { refreshUnreadChats } from "../../services/chatUnread";
import { apiRequest, clearAuth, isAuthError } from "../../services/api";
import {
  getCloudinaryAttachmentUrl,
  getPlayableVideoUrl,
  isSignedCloudinaryUrl,
} from "../../services/media";
import { downloadMessageFile } from "../../services/videos";
import {
  formatLastSeen,
  usePresenceClock,
} from "../../services/presence";
import {
  clearChatDraft,
  getChatDraft,
  saveChatDraft,
} from "../../services/chatDrafts";
import {
  getPendingChatMessages,
  savePendingChatMessages,
} from "../../services/chatOutbox";
import { goBackOrFallback } from "@/utils/navigation";

const { width, height } = Dimensions.get("window");
const MESSAGE_REACTIONS = ["❤️", "😂", "😮", "😢", "🙏"];
const MESSAGE_SEND_TIMEOUT_MS = 20000;

const getLikeUserId = (like) => String(like?._id ?? like ?? "");
const matchesPendingMessage = (pending, message) =>
  (message?.localId && pending.localId === message.localId) ||
  (String(pending.from) === String(message?.from) &&
    pending.timestamp === message?.timestamp &&
    pending.text === message?.text);

const dedupeMessages = (items) => {
  const uniqueMessages = [];
  const indexesById = new Map();

  for (const item of items) {
    const id = item?._id ? String(item._id) : null;
    if (!id || !indexesById.has(id)) {
      if (id) indexesById.set(id, uniqueMessages.length);
      uniqueMessages.push(item);
      continue;
    }

    const existingIndex = indexesById.get(id);
    uniqueMessages[existingIndex] = {
      ...uniqueMessages[existingIndex],
      ...item,
    };
  }

  return uniqueMessages;
};

const upsertMessage = (items, incoming) => {
  if (!incoming?._id) return [...items, incoming];

  const uniqueMessages = dedupeMessages(items);
  const id = String(incoming._id);
  let existingIndex = uniqueMessages.findIndex(
    (item) => String(item?._id) === id,
  );
  if (existingIndex < 0) {
    existingIndex = uniqueMessages.findIndex(
      (item) =>
        item?.localId &&
        String(item.from) === String(incoming.from) &&
        item.timestamp === incoming.timestamp &&
        item.text === incoming.text,
    );
  }
  if (existingIndex < 0) return [...uniqueMessages, incoming];

  uniqueMessages[existingIndex] = {
    ...uniqueMessages[existingIndex],
    ...incoming,
    localStatus: undefined,
  };
  return uniqueMessages;
};

function AudioAttachmentPlayer({ uri }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);

  return (
    <TouchableOpacity
      onPress={() => (status.playing ? player.pause() : player.play())}
      style={styles.audioBtn}
    >
      <Text>{status.playing ? "Pause" : "Play"}</Text>
    </TouchableOpacity>
  );
}

function VideoAttachmentPlayer({ uri, style }) {
  const playableUri = getPlayableVideoUrl(uri);
  const player = useVideoPlayer(playableUri || undefined);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!player) return;

    const subscription = player.addListener("statusChange", (payload) => {
      if (payload.status === "error") {
        setError(payload.error?.message || "Video could not be played.");
      } else if (payload.status === "readyToPlay") {
        setError(null);
      }
    });

    return () => subscription?.remove?.();
  }, [player]);

  if (error) {
    return (
      <TouchableOpacity
        style={[style, styles.videoAttachmentError]}
        onPress={async () => {
          if (!player || !playableUri) return;
          setError(null);
          try {
            await player.replaceAsync(playableUri);
            player.play();
          } catch (retryError) {
            setError(retryError?.message || "Video could not be played.");
          }
        }}
        accessibilityRole="button"
        accessibilityLabel="Retry video attachment"
      >
        <Text style={styles.videoAttachmentErrorText}>Tap to retry video</Text>
      </TouchableOpacity>
    );
  }

  return (
    <VideoView
      player={player}
      style={style}
      nativeControls
      contentFit="contain"
      playsInline
    />
  );
}

const isImage = (filename) =>
  /\.(jpg|jpeg|png|gif|webp|bmp|tiff?)$/i.test(filename || "");
const isVideo = (filename) =>
  /\.(mp4|mov|avi|mkv|webm|3gp|3gpp)$/i.test(filename || "");
const isAudio = (filename) =>
  /\.(mp3|m4a|wav|aac|ogg|flac|wma)$/i.test(filename || "");
const isPdf = (filename) => /\.pdf$/i.test(filename || "");

const formatFileSize = (bytes) => {
  if (!bytes || bytes === 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
};

const getSafeFileName = (uri, fileName) => {
  const fallbackName = uri?.split("/").pop()?.split("?")[0] || "download";
  return (fileName || fallbackName).replace(/[\\/:*?\"<>|]/g, "_");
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

const getPdfPreviewUrl = (uri) => {
  if (!uri || isSignedCloudinaryUrl(uri)) return uri;

  try {
    const url = new URL(uri);
    if (url.hostname.toLowerCase().endsWith("cloudinary.com")) {
      url.pathname = url.pathname.replace("/image/upload/", "/raw/upload/");
    }
    return url.toString();
  } catch {
    return uri;
  }
};

const getMessageDownloadUrl = async (item) => {
  const data = await downloadMessageFile(item._id);
  return {
    url:
      data?.downloadUrl ||
      data?.fileUrl ||
      data?.url ||
      data?.data?.downloadUrl ||
      data?.data?.fileUrl ||
      data?.data?.url,
    fileName: data?.fileName || data?.data?.fileName,
  };
};

const openPdf = async (uri, item) => {
  if (!uri) return;

  if (item?._id) {
    try {
      const attachment = await getMessageDownloadUrl(item);
      if (attachment.url) {
        if (Platform.OS === "web") {
          const newWindow = window.open(
            attachment.url,
            "_blank",
            "noopener,noreferrer",
          );
          if (!newWindow) {
            Alert.alert(
              "Could not open PDF",
              "Your browser blocked the new tab. Allow pop-ups and try again.",
            );
          }
          return;
        }
        await WebBrowser.openBrowserAsync(attachment.url);
        return;
      }
    } catch (error) {
      if (isAuthError(error) || error?.status === 401) {
        await clearAuth();
        Alert.alert(
          "Session expired",
          "Please sign in again to access this file.",
          [{ text: "Sign in", onPress: () => router.replace("/") }],
        );
        return;
      }
      if (error?.status === 403) {
        Alert.alert(
          "Access denied",
          "You do not have access to this file.",
        );
        return;
      }
      console.warn("Message download endpoint unavailable:", error);
    }
  }

  const previewUrl = getPdfPreviewUrl(uri);
  if (Platform.OS === "web") {
    const newWindow = window.open(previewUrl, "_blank", "noopener,noreferrer");
    if (!newWindow) {
      Alert.alert(
        "Could not open PDF",
        "Your browser blocked the new tab. Allow pop-ups and try again.",
      );
    }
    return;
  }

  try {
    await WebBrowser.openBrowserAsync(previewUrl);
  } catch (error) {
    console.error("Open PDF error:", error);
    Alert.alert(
      "Could not open PDF",
      error?.status === 401 || error?.status === 403
        ? "The file server denied access. Please sign in again or ask the server to provide a secure PDF viewing link."
        : error?.message || "Try downloading the file to view it.",
    );
  }
};

const downloadFile = async (uri, fileName) => {
  if (!uri) return;
  try {
    const name = getSafeFileName(uri, fileName);
    const token = await AsyncStorage.getItem("token");
    const signedCloudinaryUrl = isSignedCloudinaryUrl(uri);
    const authHeaders =
      token && !signedCloudinaryUrl ? { Authorization: `Bearer ${token}` } : {};
    const attachmentUrl = getCloudinaryAttachmentUrl(uri, name) || uri;
    const downloadUrls = [...new Set([uri, attachmentUrl])];

    const fixedUrls = downloadUrls;

    if (Platform.OS === "web") {
      if (typeof window === "undefined" || typeof document === "undefined") {
        return;
      }

      let objectUrl = null;
      let lastResponseError = null;
      let shouldUseBrowserFallback = false;

      try {
        for (const downloadUrl of fixedUrls) {
          try {
            const response = await fetch(downloadUrl, {
              mode: "cors",
              headers: authHeaders,
            });
            if (!response.ok) {
              lastResponseError = new Error(
                `Download failed with HTTP ${response.status}`,
              );
              lastResponseError.status = response.status;
              continue;
            }

            const blob = await response.blob();
            if (!blob.size) throw new Error("The downloaded file is empty.");
            objectUrl = URL.createObjectURL(blob);
            triggerBrowserDownload(objectUrl, name);
            return;
          } catch (requestError) {
            if (requestError?.status !== 401 && requestError?.status !== 403) {
              shouldUseBrowserFallback = true;
            }
            lastResponseError = requestError;
          }
        }

        if (shouldUseBrowserFallback && lastResponseError?.status == null) {
          triggerBrowserDownload(attachmentUrl, name);
          return;
        }

        throw lastResponseError || new Error("Could not download file.");
      } finally {
        if (objectUrl) {
          setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
        }
      }
    }

    let downloadedFile;
    let lastDownloadError;
    for (const downloadUrl of fixedUrls) {
      try {
        downloadedFile = await FileSystem.File.downloadFileAsync(
          downloadUrl,
          new FileSystem.File(FileSystem.Paths.document, name),
          { idempotent: true, headers: authHeaders },
        );
        break;
      } catch (error) {
        lastDownloadError = error;
      }
    }

    if (!downloadedFile) {
      throw lastDownloadError || new Error("Could not download file.");
    }

    if (downloadedFile?.uri) {
      Alert.alert("Download complete", `${name} saved to your device.`);
    }
  } catch (error) {
    console.error("File download error:", {
      fileUrl: uri,
      status: error?.status,
      message: error?.message,
    });
    const message =
      error?.status === 401 || error?.status === 403
        ? "The file host denied access. The server must make this file downloadable or provide a signed download link."
        : error?.message || "Could not download file.";
    Alert.alert("Download failed", message);
  }
};

const downloadMessageAttachment = async (item, uri, fileName) => {
  if (item?._id) {
    try {
      const attachment = await getMessageDownloadUrl(item);
      if (attachment.url) {
        await downloadFile(attachment.url, attachment.fileName || fileName);
        return;
      }
    } catch (error) {
      // If the signed-download endpoint rejected auth, do not fall through to
      // direct Cloudinary fetch — restricted resources return 401 there too.
      if (isAuthError(error) || error?.status === 401) {
        await clearAuth();
        Alert.alert(
          "Session expired",
          "Please sign in again to download this file.",
          [{ text: "Sign in", onPress: () => router.replace("/") }],
        );
        return;
      }
      if (error?.status === 403) {
        Alert.alert(
          "Access denied",
          "You do not have access to this file.",
        );
        return;
      }
      console.warn("Message download endpoint unavailable:", error);
    }
  }

  await downloadFile(uri, fileName);
};

const FileMessage = ({ item }) => {
  const uri = item.fileUrl || item.videoUrl || item.imageUrl || item.audioUrl;
  if (!uri) return null;

  const fileName =
    item.fileName || uri.split("/").pop().split("?")[0] || "file";
  const fileSize = formatFileSize(item.fileSize);

  if (isImage(fileName)) {
    return (
      <View style={styles.filePreview}>
        <Image source={{ uri }} style={styles.fileImage} resizeMode="cover" />
        <FileMeta name={fileName} size={fileSize} />
        <DownloadButton uri={uri} fileName={fileName} />
      </View>
    );
  }
  if (isVideo(fileName)) {
    return (
      <View style={styles.filePreview}>
        <VideoAttachmentPlayer uri={uri} style={styles.fileVideo} />
        <FileMeta name={fileName} size={fileSize} />
        <DownloadButton uri={uri} fileName={fileName} />
      </View>
    );
  }

  if (isAudio(fileName)) {
    return (
      <View style={styles.filePreview}>
        <AudioAttachmentPlayer uri={uri} />
        <FileMeta name={fileName} size={fileSize} />
        <DownloadButton uri={uri} fileName={fileName} />
      </View>
    );
  }

  if (isPdf(fileName)) {
    return (
      <View
        style={[
          styles.fileBox,
          { flexDirection: "row", alignItems: "center", gap: 8 },
        ]}
      >
        <FileText size={24} color="#ff3b30" />
        <TouchableOpacity
          style={{ flex: 1 }}
          onPress={() => openPdf(uri, item)}
          accessibilityRole="button"
          accessibilityLabel={`Open ${fileName}`}
        >
          <Text style={styles.fileText}>
            {fileName.length > 30 ? fileName.slice(0, 27) + "..." : fileName}
          </Text>
          {fileSize ? (
            <Text style={styles.fileSizeText}>{fileSize}</Text>
          ) : null}
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.downloadBtn}
          onPress={() => downloadMessageAttachment(item, uri, fileName)}
          accessibilityLabel={`Download ${fileName}`}
        >
          <Download size={18} color="#666" />
        </TouchableOpacity>
      </View>
    );
  }

  const Icon = isImage(fileName) ? ImageIcon : FileText;
  return (
    <TouchableOpacity
      style={styles.fileBox}
      onPress={() => downloadFile(uri, fileName)}
      accessibilityRole="button"
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon size={20} color="#3b82f6" />
        <View style={{ flex: 1 }}>
          <Text style={styles.fileText}>
            {fileName.length > 30 ? fileName.slice(0, 27) + "..." : fileName}
          </Text>
          {fileSize ? (
            <Text style={styles.fileSizeText}>{fileSize}</Text>
          ) : null}
        </View>
        <Download size={16} color="#666" />
      </View>
    </TouchableOpacity>
  );
};

function FileMeta({ name, size }) {
  return (
    <View style={styles.fileInfoRow}>
      <Text style={styles.fileText}>
        {name.length > 30 ? name.slice(0, 27) + "..." : name}
      </Text>
      {size ? <Text style={styles.fileSizeText}>{size}</Text> : null}
    </View>
  );
}

function DownloadButton({ uri, fileName }) {
  return (
    <TouchableOpacity
      style={styles.downloadBtn}
      onPress={() => downloadFile(uri, fileName)}
      accessibilityLabel={`Download ${fileName}`}
    >
      <Download size={18} color="#666" />
    </TouchableOpacity>
  );
}

export default function Chat() {
  const { receiverId, receiverName, profilePic } = useLocalSearchParams();
  const API_URL = Constants.expoConfig.extra.API_URL;

  const socketRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const pendingMessagesRef = useRef([]);
  const messageSendTimeoutsRef = useRef(new Map());
  const serverMessagesRef = useRef([]);
  const now = usePresenceClock();
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [chatLoadError, setChatLoadError] = useState("");
  const [input, setInput] = useState("");
  const [userId, setUserId] = useState(null);
  const [authenticatedUserId, setAuthenticatedUserId] = useState(null);
  const [receiverOnline, setReceiverOnline] = useState(false);
  const [receiverLastSeen, setReceiverLastSeen] = useState(null);
  const [presenceLoaded, setPresenceLoaded] = useState(false);
  const [receiverTyping, setReceiverTyping] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [previewMeta, setPreviewMeta] = useState(null);
  const [imageModal, setImageModal] = useState({ visible: false, uri: null });
  const [deleteModal, setDeleteModal] = useState({
    visible: false,
    message: null,
  });
  const [messageActions, setMessageActions] = useState(null);
  const [copied, setCopied] = useState(false);
  const [attachmentMenuVisible, setAttachmentMenuVisible] = useState(false);

  const flatListRef = useRef(null);
  const draftLoadedRef = useRef(false);
  const draftReceiverRef = useRef(null);
  const latestInputRef = useRef("");
  const draftSaveTimeoutRef = useRef(null);
  const insets = useSafeAreaInsets();

  const markPendingMessageFailed = useCallback(async (localId) => {
    const timeout = messageSendTimeoutsRef.current.get(localId);
    if (timeout) clearTimeout(timeout);
    messageSendTimeoutsRef.current.delete(localId);

    const pending = pendingMessagesRef.current.map((message) =>
      message.localId === localId
        ? { ...message, localStatus: "failed" }
        : message,
    );
    pendingMessagesRef.current = pending;
    setMessages((current) =>
      current.map((message) =>
        message.localId === localId
          ? { ...message, localStatus: "failed" }
          : message,
      ),
    );
    try {
      await savePendingChatMessages(receiverId, pending);
    } catch (error) {
      console.error("Could not save failed chat message:", error);
    }
  }, [receiverId]);

  const removePendingMessage = useCallback(async (localId) => {
    const timeout = messageSendTimeoutsRef.current.get(localId);
    if (timeout) clearTimeout(timeout);
    messageSendTimeoutsRef.current.delete(localId);
    const pending = pendingMessagesRef.current.filter(
      (message) => message.localId !== localId,
    );
    pendingMessagesRef.current = pending;
    try {
      await savePendingChatMessages(receiverId, pending);
    } catch (error) {
      console.error("Could not update pending chat messages:", error);
    }
  }, [receiverId]);

  const transmitPendingMessage = useCallback(async (message) => {
    const socket = socketRef.current;
    if (!socket?.connected) {
      await markPendingMessageFailed(message.localId);
      return;
    }

    const pending = pendingMessagesRef.current.map((current) =>
      current.localId === message.localId
        ? { ...current, localStatus: "sending" }
        : current,
    );
    pendingMessagesRef.current = pending;
    setMessages((current) =>
      current.map((currentMessage) =>
        currentMessage.localId === message.localId
          ? { ...currentMessage, localStatus: "sending" }
          : currentMessage,
      ),
    );

    try {
      await savePendingChatMessages(receiverId, pending);
    } catch (error) {
      console.error("Could not save outgoing chat message:", error);
      await markPendingMessageFailed(message.localId);
      return;
    }

    socket.emit("message", {
      from: message.from,
      to: message.to,
      text: message.text,
      timestamp: message.timestamp,
    });
    const timeout = setTimeout(() => {
      void markPendingMessageFailed(message.localId);
    }, MESSAGE_SEND_TIMEOUT_MS);
    messageSendTimeoutsRef.current.set(message.localId, timeout);
  }, [markPendingMessageFailed, receiverId]);

  const retryMessage = useCallback((message) => {
    if (message?.localStatus !== "failed") return;
    if (message?.fileUri) {
      // Retry file upload
      void sendFile(message.fileUri, message.fileMeta || {}, message);
    } else {
      // Retry text message
      void transmitPendingMessage(message);
    }
  }, [transmitPendingMessage, sendFile]);

  useEffect(() => {
    if (!receiverId) return undefined;
    let active = true;
    const sendTimeouts = messageSendTimeoutsRef.current;
    pendingMessagesRef.current = [];
    serverMessagesRef.current = [];

    getPendingChatMessages(receiverId)
      .then((storedMessages) => {
        if (!active) return;
        const pending = storedMessages
          .filter(
            (message) =>
              !serverMessagesRef.current.some((serverMessage) =>
                matchesPendingMessage(message, serverMessage),
              ),
          )
          .map((message) => ({ ...message, localStatus: "failed" }));
        pendingMessagesRef.current = pending;
        setMessages((current) => dedupeMessages([...current, ...pending]));
        return savePendingChatMessages(receiverId, pending);
      })
      .catch((error) => {
        if (active) console.error("Could not restore pending chat messages:", error);
      });

    return () => {
      active = false;
      sendTimeouts.forEach(clearTimeout);
      sendTimeouts.clear();
    };
  }, [receiverId]);

  const guessMimeTypeFromName = (name) => {
    if (!name) return "application/octet-stream";
    const ext = name.split(".").pop().toLowerCase();
    const map = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      gif: "image/gif",
      webp: "image/webp",
      pdf: "application/pdf",
      txt: "text/plain",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ppt: "application/vnd.ms-powerpoint",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      xls: "application/vnd.ms-excel",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      mp4: "video/mp4",
      mov: "video/quicktime",
      mp3: "audio/mpeg",
      m4a: "audio/mp4",
      wav: "audio/wav",
    };
    return map[ext] || "application/octet-stream";
  };

  const getLocalPath = async (uri) => {
    if (!uri.startsWith("content://")) return uri;
    const tempFile = new FileSystem.File(
      FileSystem.Paths.cache,
      `${Date.now()}.tmp`,
    );
    await FileSystem.copyAsync({ from: uri, to: tempFile.uri });
    return tempFile.uri;
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images", "videos"],
        quality: 0.7,
      });
      if (!result.canceled && result.assets?.length > 0) {
        const asset = result.assets[0];
        const uri = await getLocalPath(asset.uri);
        const name = asset.fileName || uri.split("/").pop();
        const type =
          asset.mimeType ||
          (asset.type === "video" ? "video/mp4" : "image/jpeg");
        setPreviewFile(uri);
        setPreviewMeta({ name, type, file: asset.file });
      }
    } catch (err) {
      console.error("pickImage error:", err);
      Alert.alert("Error", "Could not pick image or video.");
    }
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
      });
      const file = result.assets?.[0] || result;
      if (file && file.uri && file.type !== "cancel") {
        const uri = await getLocalPath(file.uri);
        const name = file.name || uri.split("/").pop();
        const type = file.mimeType || guessMimeTypeFromName(name);
        setPreviewFile(uri);
        setPreviewMeta({ name, type, file: file.file });
      }
    } catch (err) {
      console.error("pickDocument error:", err);
      Alert.alert("Error", "Could not pick file.");
    }
  };

  const sendFile = useCallback(async (fileUri, meta, existingMessage = null) => {
    let token;
    try {
      token = await AsyncStorage.getItem("token");
    } catch (storageError) {
      console.error("Could not read auth session:", storageError);
      Alert.alert("Sign in required", "Please sign in before sending files.");
      return;
    }

    if (!token) {
      Alert.alert(
        "Sign in required",
        "Your session is missing or expired. Please sign in before sending files.",
        [{ text: "Sign in", onPress: () => router.replace("/") }],
      );
      return;
    }

    // Create or reuse a pending message for retry support
    const localId =
      existingMessage?.localId ||
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const name = meta.name || fileUri.split("/").pop();
    const type = meta.type || guessMimeTypeFromName(name);

    if (!existingMessage) {
      const pendingMsg = {
        localId,
        from: userId,
        to: receiverId,
        text: `📎 ${name}`,
        timestamp: new Date().toISOString(),
        localStatus: "sending",
        fileUri,
        fileMeta: meta,
      };
      setMessages((prev) => upsertMessage(prev, pendingMsg));
      const pending = [...pendingMessagesRef.current, pendingMsg];
      pendingMessagesRef.current = pending;
      try {
        await savePendingChatMessages(receiverId, pending);
      } catch (error) {
        console.error("Could not save outgoing file message:", error);
        await markPendingMessageFailed(localId);
        Alert.alert(
          "Message not saved",
          "This file could not be stored on your device. Please try again.",
        );
        return;
      }
    } else {
      // Mark as sending on retry
      const pending = pendingMessagesRef.current.map((m) =>
        m.localId === localId ? { ...m, localStatus: "sending" } : m,
      );
      pendingMessagesRef.current = pending;
      setMessages((prev) =>
        prev.map((m) =>
          m.localId === localId ? { ...m, localStatus: "sending" } : m,
        ),
      );
      try {
        await savePendingChatMessages(receiverId, pending);
      } catch (error) {
        console.error("Could not save outgoing file message:", error);
      }
    }

    try {
      setUploading(true);
      const formData = new FormData();
      formData.append("from", userId);
      formData.append("to", receiverId);
      if (Platform.OS === "web") {
        let browserFile = meta.file;
        if (!browserFile) {
          const fileResponse = await fetch(fileUri);
          if (!fileResponse.ok) {
            throw new Error("Could not read the selected file.");
          }
          browserFile = await fileResponse.blob();
        }
        // Convert Blob to File so FormData can attach a filename
        if (browserFile instanceof Blob && !(browserFile instanceof File)) {
          browserFile = new File([browserFile], name, { type });
        } else if (browserFile instanceof Blob && !browserFile.name) {
          browserFile = new File([browserFile], name, { type });
        }
        formData.append("file", browserFile);
      } else {
        formData.append("file", { uri: fileUri, name, type });
      }

      const res = await fetch(`${API_URL}/messages/send-file`, {
        method: "POST",
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: formData,
      });

      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { message: text };
      }

      if (!res.ok) {
        const requestError = new Error(
          data.message || text || `Upload failed with HTTP ${res.status}`,
        );
        requestError.status = res.status;
        throw requestError;
      }

      if (data.success) {
        socketRef.current?.emit("message", data.message);
        setMessages((prev) => {
          const withoutPending = prev.filter(
            (m) => m.localId !== localId,
          );
          return upsertMessage(withoutPending, data.message);
        });
        const pending = pendingMessagesRef.current.filter(
          (m) => m.localId !== localId,
        );
        pendingMessagesRef.current = pending;
        try {
          await savePendingChatMessages(receiverId, pending);
        } catch (error) {
          console.error("Could not update pending messages:", error);
        }
        setPreviewFile(null);
        setPreviewMeta(null);
      } else {
        throw new Error(data.message || "Upload failed");
      }
    } catch (err) {
      console.error("sendFile error:", err);
      await markPendingMessageFailed(localId);
      if (isAuthError(err)) {
        await clearAuth();
        Alert.alert(
          "Session expired",
          "Please sign in again before sending files.",
          [{ text: "Sign in", onPress: () => router.replace("/") }],
        );
      } else {
        Alert.alert("Upload failed", err.message || "Error uploading file");
      }
    } finally {
      setUploading(false);
    }
  }, [userId, receiverId, API_URL, router, markPendingMessageFailed, clearAuth, upsertMessage, savePendingChatMessages]);

  useEffect(() => {
    const loadUser = async () => {
      const [[, storedPhone], [, storedUserId]] =
        await AsyncStorage.multiGet(["phoneNumber", "userId"]);
      if (storedPhone) setUserId(storedPhone);
      if (storedUserId) setAuthenticatedUserId(storedUserId);
    };
    loadUser();
  }, []);

  useEffect(() => {
    if (!receiverId || !userId) return undefined;

    const receiverKey = String(receiverId);
    let active = true;
    latestInputRef.current = "";
    const inputResetTimeout = setTimeout(() => {
      if (active) setInput("");
    }, 0);
    draftLoadedRef.current = false;
    draftReceiverRef.current = receiverKey;

    getChatDraft(receiverKey).then((draft) => {
      if (!active || draftReceiverRef.current !== receiverKey) return;

      draftLoadedRef.current = true;
      if (!latestInputRef.current.trim() && draft) {
        latestInputRef.current = draft;
        setInput(draft);
      }
    });

    return () => {
      active = false;
      clearTimeout(inputResetTimeout);
      if (draftSaveTimeoutRef.current) {
        clearTimeout(draftSaveTimeoutRef.current);
      }
      if (draftReceiverRef.current === receiverKey) {
        void saveChatDraft(receiverKey, latestInputRef.current);
      }
    };
  }, [receiverId, userId]);

  useEffect(() => {
    latestInputRef.current = input;
    if (!draftLoadedRef.current || !receiverId) return undefined;

    if (draftSaveTimeoutRef.current) {
      clearTimeout(draftSaveTimeoutRef.current);
    }
    draftSaveTimeoutRef.current = setTimeout(() => {
      void saveChatDraft(receiverId, input);
    }, 400);

    return () => {
      if (draftSaveTimeoutRef.current) {
        clearTimeout(draftSaveTimeoutRef.current);
      }
    };
  }, [input, receiverId]);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener(
      "change",
      (nextState) => {
        if (nextState !== "active" && draftLoadedRef.current && receiverId) {
          void saveChatDraft(receiverId, latestInputRef.current);
        }
      },
    );

    return () => appStateSubscription.remove();
  }, [receiverId]);

  useEffect(() => {
    let active = true;
    if (!receiverId) return undefined;

    fetch(`${API_URL}/user-info/${encodeURIComponent(receiverId)}`)
      .then((response) => {
        if (!response.ok) throw new Error(`Presence request failed (${response.status})`);
        return response.json();
      })
      .then((data) => {
        if (!active || !data.success) return;
        setReceiverOnline(Boolean(data.user.online));
        setReceiverLastSeen(data.user.lastSeen || null);
        setPresenceLoaded(true);
      })
      .catch((error) => {
        if (active) {
          console.warn("Could not load user presence:", error.message);
          setPresenceLoaded(true);
        }
      });

    return () => {
      active = false;
    };
  }, [API_URL, receiverId]);

  useEffect(() => {
    if (!userId || !receiverId) return;
    let active = true;
    let historyTimeout = null;

    const startHistoryLoad = () => {
      setLoadingMessages(true);
      setChatLoadError("");
      if (historyTimeout) clearTimeout(historyTimeout);
      historyTimeout = setTimeout(() => {
        if (!active) return;
        setLoadingMessages(false);
        setChatLoadError(
          "We couldn’t load this conversation. Check your connection and try again.",
        );
      }, 20000);
    };

    const finishHistoryLoad = () => {
      if (historyTimeout) clearTimeout(historyTimeout);
      historyTimeout = null;
      setLoadingMessages(false);
    };

    startHistoryLoad();
    setActiveNotificationChat(receiverId);
    const newSocket = io(`${API_URL}`, { transports: ["websocket"] });
    socketRef.current = newSocket;

    const sendPresence = (isActive) => {
      newSocket.emit("appState", {
        phoneNumber: userId,
        state: isActive ? "active" : "background",
      });
      if (isActive) {
        startHistoryLoad();
        newSocket.emit("viewChat", {
          phoneNumber: userId,
          chatWith: receiverId,
        });
        newSocket.emit("loadHistory", { from: userId, to: receiverId });
      } else {
        newSocket.emit("leaveChat", { phoneNumber: userId });
      }
    };

    newSocket.on("connect", () => {
      setSocketConnected(true);
      newSocket.emit("login", userId);
      sendPresence(AppState.currentState === "active");
    });
    newSocket.on("disconnect", () => setSocketConnected(false));

    const updatePresence = ({ phoneNumber, online, lastSeen }) => {
      if (String(phoneNumber) !== String(receiverId)) return;
      setReceiverOnline(Boolean(online));
      setReceiverLastSeen(lastSeen || null);
      setPresenceLoaded(true);
    };

    newSocket.on("presenceUpdate", updatePresence);
    newSocket.on("userOnline", (phoneNumber) => {
      if (String(phoneNumber) === String(receiverId)) {
        setReceiverOnline(true);
        setPresenceLoaded(true);
      }
    });
    newSocket.on("userOffline", (phoneNumber) => {
      if (String(phoneNumber) === String(receiverId)) {
        setReceiverOnline(false);
        setPresenceLoaded(true);
      }
    });
    newSocket.on("typing", ({ from, isTyping }) => {
      if (String(from) === String(receiverId)) {
        setReceiverTyping(Boolean(isTyping));
      }
    });
    newSocket.on("stopTyping", ({ from }) => {
      if (String(from) === String(receiverId)) setReceiverTyping(false);
    });

    newSocket.on("history", (history) => {
      finishHistoryLoad();
      setChatLoadError("");
      const historyMessages = Array.isArray(history) ? history : [];
      serverMessagesRef.current = historyMessages;
      const acknowledged = pendingMessagesRef.current.filter((pending) =>
        historyMessages.some((message) =>
          matchesPendingMessage(pending, message),
        ),
      );
      acknowledged.forEach((message) => {
        const timeout = messageSendTimeoutsRef.current.get(message.localId);
        if (timeout) clearTimeout(timeout);
        messageSendTimeoutsRef.current.delete(message.localId);
      });
      const pending = pendingMessagesRef.current.filter(
        (message) => !acknowledged.includes(message),
      );
      pendingMessagesRef.current = pending;
      setMessages(dedupeMessages([...historyMessages, ...pending]));
      void savePendingChatMessages(receiverId, pending).catch((error) => {
        console.error("Could not reconcile pending chat messages:", error);
      });
      setTimeout(
        () => flatListRef.current?.scrollToEnd({ animated: false }),
        100,
      );
      apiRequest("/messages/mark-read", {
        method: "POST",
        body: JSON.stringify({ from: receiverId, to: userId }),
      })
        .then(() => refreshUnreadChats())
        .catch((error) => {
          console.warn("Could not mark messages as read:", error.message);
        });
    });

    newSocket.on("message", (msg) => {
      serverMessagesRef.current = upsertMessage(serverMessagesRef.current, msg);
      const acknowledged = pendingMessagesRef.current.find((message) =>
        matchesPendingMessage(message, msg),
      );
      if (acknowledged) void removePendingMessage(acknowledged.localId);
      setMessages((prev) => {
        const pendingIndex = prev.findIndex((message) =>
          matchesPendingMessage(message, msg),
        );
        if (pendingIndex < 0) return upsertMessage(prev, msg);
        const updated = [...prev];
        updated[pendingIndex] = {
          ...updated[pendingIndex],
          ...msg,
          localStatus: undefined,
        };
        return dedupeMessages(updated);
      });
      if (String(msg?.from) === String(receiverId)) {
        apiRequest("/messages/mark-read", {
          method: "POST",
          body: JSON.stringify({ from: receiverId, to: userId }),
        })
          .then(() => refreshUnreadChats())
          .catch((error) => {
            console.warn("Could not mark incoming message as read:", error.message);
          });
      }
      setTimeout(
        () => flatListRef.current?.scrollToEnd({ animated: true }),
        100,
      );
    });

    newSocket.on("messageSent", (msg) => {
      serverMessagesRef.current = upsertMessage(serverMessagesRef.current, msg);
      const acknowledged = pendingMessagesRef.current.find((message) =>
        matchesPendingMessage(message, msg),
      );
      if (acknowledged) void removePendingMessage(acknowledged.localId);
      setMessages((prev) => {
        const pendingIndex = prev.findIndex((message) =>
          matchesPendingMessage(message, msg),
        );
        if (pendingIndex < 0) return upsertMessage(prev, msg);
        const updated = [...prev];
        updated[pendingIndex] = {
          ...updated[pendingIndex],
          ...msg,
          localStatus: undefined,
        };
        return dedupeMessages(updated);
      });
    });

    newSocket.on("messageDelivered", ({ messageId, status, deliveredAt }) => {
      if (!messageId) return;
      setMessages((prev) =>
        prev.map((m) =>
          String(m._id) === String(messageId)
            ? {
                ...m,
                status: status || "delivered",
                deliveredAt: deliveredAt || m.deliveredAt || new Date().toISOString(),
                read: Boolean(m.read),
              }
            : m,
        ),
      );
    });

    newSocket.on("messageRead", ({ messageIds, status, seenAt }) => {
      if (!Array.isArray(messageIds) || !messageIds.length) return;
      setMessages((prev) =>
        prev.map((m) =>
          messageIds.some((id) => String(id) === String(m._id))
            ? {
                ...m,
                status: status || "seen",
                seenAt: seenAt || m.seenAt || new Date().toISOString(),
                read: true,
              }
            : m,
        ),
      );
    });

    newSocket.on("messageDeleted", (deletedId) => {
      setMessages((prev) =>
        prev.filter((message) => String(message._id) !== String(deletedId)),
      );
    });

    newSocket.on(
      "messageLikeUpdate",
      ({ messageId, userId: likerId, liked, likesCount }) => {
        setMessages((prev) =>
          prev.map((m) =>
            String(m._id) === String(messageId)
              ? (() => {
                  const likes = (m.likes || []).filter(
                    (like) => getLikeUserId(like) !== String(likerId),
                  );
                  if (liked) likes.push(likerId);
                  return {
                    ...m,
                    liked:
                      String(likerId) === String(authenticatedUserId)
                        ? liked
                        : m.liked,
                    likesCount,
                    likes,
                  };
                })()
              : m,
          ),
        );
      },
    );

    newSocket.on("messageReactionUpdate", ({ messageId, reactions }) => {
      if (!messageId || !Array.isArray(reactions)) return;
      setMessages((prev) =>
        prev.map((message) =>
          String(message._id) === String(messageId)
            ? { ...message, reactions }
            : message,
        ),
      );
    });

    const handleAppStateChange = (nextAppState) => {
      const isActive = nextAppState === "active";
      sendPresence(isActive);
      if (isActive) {
        setActiveNotificationChat(receiverId);
      } else {
        setActiveNotificationChat(null);
      }
    };
    const appStateListener = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );

    return () => {
      active = false;
      if (historyTimeout) clearTimeout(historyTimeout);
      clearTimeout(typingTimeoutRef.current);
      newSocket.emit("stopTyping", { from: userId, to: receiverId });
      newSocket.emit("leaveChat", { phoneNumber: userId });
      setActiveNotificationChat(null);
      setSocketConnected(false);
      appStateListener.remove();
      newSocket.disconnect();
    };
  }, [API_URL, userId, receiverId, authenticatedUserId, removePendingMessage]);

  const confirmDelete = (message) => {
    setMessageActions(null);
    setDeleteModal({ visible: true, message });
  };
  const deleteMessage = async () => {
    try {
      const msgId = deleteModal.message?._id;
      if (!msgId) return;

      const token = await AsyncStorage.getItem("token");
      const res = await fetch(`${API_URL}/messages/${msgId}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (data.success) {
        setMessages((prev) =>
          prev.filter((message) => String(message._id) !== String(msgId)),
        );
      } else {
        Alert.alert("Error", data.message || "Failed to delete message.");
      }
    } catch (err) {
      console.error(err);
      Alert.alert("Error", "Failed to delete message.");
    } finally {
      setDeleteModal({ visible: false, message: null });
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || !socketRef.current?.connected || !userId) return;
    clearTimeout(typingTimeoutRef.current);
    socketRef.current.emit("stopTyping", { from: userId, to: receiverId });
    const msg = {
      localId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      from: userId,
      to: receiverId,
      text: input.trim(),
      timestamp: new Date().toISOString(),
      localStatus: "sending",
    };
    setMessages((prev) => upsertMessage(prev, msg));
    const pending = [...pendingMessagesRef.current, msg];
    pendingMessagesRef.current = pending;
    try {
      await savePendingChatMessages(receiverId, pending);
    } catch (error) {
      console.error("Could not save outgoing chat message:", error);
      await markPendingMessageFailed(msg.localId);
      Alert.alert(
        "Message not saved",
        "This message could not be stored on your device. Please try again.",
      );
      return;
    }

    latestInputRef.current = "";
    setInput("");
    void clearChatDraft(receiverId);
    await transmitPendingMessage(msg);
  };

  const handleInputChange = (text) => {
    latestInputRef.current = text;
    setInput(text);
    if (!socketRef.current?.connected || !userId) return;

    if (text.trim()) {
      socketRef.current.emit("typing", {
        from: userId,
        to: receiverId,
        isTyping: true,
      });
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socketRef.current?.emit("stopTyping", {
          from: userId,
          to: receiverId,
        });
      }, 1500);
    } else {
      clearTimeout(typingTimeoutRef.current);
      socketRef.current.emit("stopTyping", { from: userId, to: receiverId });
    }
  };

  const handleLike = (item) => {
    if (
      !socketRef.current?.connected ||
      !authenticatedUserId ||
      !item?._id
    ) {
      return;
    }
    const alreadyLiked = (item.likes || []).some(
      (like) => getLikeUserId(like) === String(authenticatedUserId),
    );
    socketRef.current.emit("likeMessage", {
      messageId: item._id,
    });
    setMessages((prev) =>
      prev.map((m) =>
        String(m._id) === String(item._id)
          ? (() => {
              const likes = (m.likes || []).filter(
                (like) =>
                  getLikeUserId(like) !== String(authenticatedUserId),
              );
              if (!alreadyLiked) likes.push(authenticatedUserId);
              return {
                ...m,
                liked: !alreadyLiked,
                likesCount: alreadyLiked
                  ? Math.max(0, (m.likesCount || 0) - 1)
                  : (m.likesCount || 0) + 1,
                likes,
              };
            })()
          : m,
      ),
    );
  };

  const applyMessageReaction = (message, emoji) => {
    if (!socketRef.current?.connected || !message?._id) {
      Alert.alert("Not connected", "Reconnect to the chat and try again.");
      return;
    }
    socketRef.current.emit("messageReaction", {
      messageId: message._id,
      emoji,
    });
    setMessageActions(null);
  };

  const copyMessage = (message) => {
    const content = message?.text || message?.fileUrl || message?.fileName;
    if (!content) {
      Alert.alert("Nothing to copy", "This message has no copyable content.");
      return;
    }
    setMessageActions(null);
    void copyToClipboard(content);
  };

  const copyToClipboard = async (text) => {
    if (!text) return;
    try {
      await Clipboard.setStringAsync(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      Alert.alert("Copied", "Text copied to clipboard.");
    }
  };

  const handleMessagePress = (item) => {
    const uri = item.fileUrl || item.videoUrl || item.imageUrl || item.audioUrl;
    const fileName = item.fileName || uri?.split("/").pop() || "";
    if (item.text) {
      copyToClipboard(item.text);
    } else if (uri) {
      if (isImage(fileName)) {
        setImageModal({ visible: true, uri });
      } else if (!isAudio(fileName) && !isVideo(fileName) && !isPdf(fileName)) {
        downloadFile(uri, fileName);
      }
    }
  };

  const getMessageStatus = (item, mine) => {
    if (!mine) return null;
    if (item?.localStatus === "sending") {
      return {
        label: "Sending",
        sending: true,
        color: ChatTokens.muted,
        backgroundColor: "rgba(120, 130, 140, 0.12)",
      };
    }
    if (item?.localStatus === "failed") {
      return {
        label: "Failed · Retry",
        failed: true,
        color: "#d64545",
        backgroundColor: "rgba(214, 69, 69, 0.12)",
      };
    }
    if (item?.read || item?.status === "seen" || item?.seenAt) {
      return {
        label: "Seen",
        Icon: Eye,
        color: "#3977d5",
        backgroundColor: "rgba(57, 119, 213, 0.12)",
      };
    }
    if (item?.status === "delivered" || item?.deliveredAt) {
      return {
        label: "Delivered",
        Icon: Inbox,
        color: "#16866f",
        backgroundColor: "rgba(22, 134, 111, 0.12)",
      };
    }
    return {
      label: "Sent",
      Icon: Send,
      color: ChatTokens.muted,
      backgroundColor: "rgba(120, 130, 140, 0.12)",
    };
  };

  const AnimatedMessage = ({ item, isMine }) => {
    const isLiked = (item.likes || []).some(
      (like) =>
        authenticatedUserId &&
        getLikeUserId(like) === String(authenticatedUserId),
    );
    const likesCountNum = item.likesCount ?? (item.likes || []).length;
    const readState = getMessageStatus(item, isMine);
    const reactionGroups = (item.reactions || []).reduce((groups, reaction) => {
      if (!reaction?.emoji) return groups;
      groups[reaction.emoji] = groups[reaction.emoji] || {
        count: 0,
        selected: false,
      };
      groups[reaction.emoji].count += 1;
      if (String(reaction.userId) === String(authenticatedUserId)) {
        groups[reaction.emoji].selected = true;
      }
      return groups;
    }, {});

    return (
      <Pressable
        onPress={() => handleMessagePress(item)}
        onLongPress={() => setMessageActions(item)}
        style={{
          alignSelf: isMine ? "flex-end" : "flex-start",
        }}
      >
        <View
          style={[
            styles.messageBox,
            isMine ? styles.myMessage : styles.theirMessage,
          ]}
        >
          {item.text ? (
            <Text style={styles.messageText}>
              {item.text}
            </Text>
          ) : null}
          {item.fileUrl || item.videoUrl || item.imageUrl || item.audioUrl ? (
            <FileMessage item={item} />
          ) : null}
          <View style={styles.messageFooter}>
            <Text style={styles.timestamp}>
              {new Date(item.timestamp || item.createdAt).toLocaleTimeString(
                [],
                {
                  hour: "2-digit",
                  minute: "2-digit",
                },
              )}
            </Text>
            {readState?.failed ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Message failed to send. Retry"
                onPress={() => retryMessage(item)}
                style={[
                  styles.messageStatusBadge,
                  { backgroundColor: readState.backgroundColor },
                ]}
              >
                <RotateCcw size={11} color={readState.color} strokeWidth={2.5} />
                <Text style={[styles.messageStatusText, { color: readState.color }]}>
                  {readState.label}
                </Text>
              </TouchableOpacity>
            ) : readState ? (
              <View
                accessibilityLabel={`Message ${readState.label.toLowerCase()}`}
                style={[
                  styles.messageStatusBadge,
                  { backgroundColor: readState.backgroundColor },
                ]}
              >
                {readState.sending ? (
                  <ActivityIndicator size="small" color={readState.color} />
                ) : (
                  <readState.Icon
                    size={11}
                    color={readState.color}
                    strokeWidth={2.5}
                  />
                )}
                <Text style={[styles.messageStatusText, { color: readState.color }]}>
                  {readState.label}
                </Text>
              </View>
            ) : null}
            <TouchableOpacity
              onPress={() => handleLike(item)}
              style={styles.likeButton}
              activeOpacity={0.7}
              hitSlop={8}
              accessibilityLabel={isLiked ? "Unlike" : "Like"}
            >
              <Heart
                size={16}
                color={isLiked ? "#ff3b30" : "#888"}
                fill={isLiked ? "#ff3b30" : "none"}
              />
              {likesCountNum > 0 && (
                <Text
                  style={[styles.likeCount, isLiked && styles.likeCountActive]}
                >
                  {likesCountNum}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
        {Object.keys(reactionGroups).length > 0 ? (
          <View
            style={[
              styles.reactionList,
              { alignSelf: isMine ? "flex-end" : "flex-start" },
            ]}
          >
            {Object.entries(reactionGroups).map(([emoji, reaction]) => (
              <TouchableOpacity
                key={emoji}
                accessibilityLabel={`${emoji} reaction, ${reaction.count}`}
                onPress={() => applyMessageReaction(item, emoji)}
                style={[
                  styles.reactionChip,
                  reaction.selected && styles.reactionChipSelected,
                ]}
              >
                <Text style={styles.reactionEmoji}>{emoji}</Text>
                <Text style={styles.reactionCount}>{reaction.count}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <>
      <Modal
        visible={Boolean(messageActions)}
        transparent
        animationType="fade"
        onRequestClose={() => setMessageActions(null)}
      >
        <View style={styles.actionOverlay}>
          <Pressable
            accessibilityLabel="Close message actions"
            style={StyleSheet.absoluteFill}
            onPress={() => setMessageActions(null)}
          />
          <View style={styles.actionSheet}>
            <View style={styles.actionHandle} />
            <Text style={styles.actionTitle}>React to message</Text>
            <View style={styles.reactionPicker}>
              {MESSAGE_REACTIONS.map((emoji) => (
                <TouchableOpacity
                  key={emoji}
                  accessibilityLabel={`React with ${emoji}`}
                  onPress={() =>
                    applyMessageReaction(messageActions, emoji)
                  }
                  style={styles.reactionOption}
                >
                  <Text style={styles.reactionOptionEmoji}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.actionDivider} />
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => copyMessage(messageActions)}
              style={styles.messageActionRow}
            >
              <Copy size={19} color={ChatTokens.text} />
              <Text style={styles.messageActionText}>Copy</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => confirmDelete(messageActions)}
              style={styles.messageActionRow}
            >
              <Trash2 size={19} color="#d64545" />
              <Text style={[styles.messageActionText, styles.deleteActionText]}>
                Delete
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={deleteModal.visible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Delete message?</Text>
            <Text style={styles.modalCopy}>
              This removes the message from this conversation.
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                accessibilityLabel="Delete message"
                accessibilityRole="button"
                onPress={deleteMessage}
                style={[styles.modalBtn, styles.deleteBtn]}
              >
                <Text style={styles.deleteTxt}>Delete</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityLabel="Cancel delete message"
                accessibilityRole="button"
                onPress={() =>
                  setDeleteModal({ visible: false, message: null })
                }
                style={[styles.modalBtn, styles.modalCancelBtn]}
              >
                <Text style={styles.modalCancelTxt}>Cancel</Text>
              </TouchableOpacity>
            </View>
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

      {copied && (
        <View style={styles.copyToast}>
          <Check size={16} color="#fff" />
          <Text style={styles.copyToastText}>Copied to clipboard</Text>
        </View>
      )}

      {previewFile && (
        <View style={styles.previewOverlay}>
          <View style={styles.previewHeader}>
            <Text style={styles.previewTitle}>Send file</Text>
            <TouchableOpacity
              accessibilityLabel="Close file preview"
              accessibilityRole="button"
              onPress={() => {
                setPreviewFile(null);
                setPreviewMeta(null);
              }}
              style={styles.previewClose}
            >
              <X color={ChatTokens.text} size={21} strokeWidth={2} />
            </TouchableOpacity>
          </View>
          {previewMeta?.type?.startsWith("image/") ? (
            <Image
              source={{ uri: previewFile }}
              style={styles.previewImage}
              resizeMode="cover"
            />
          ) : previewMeta?.type?.startsWith("video/") ? (
            <VideoAttachmentPlayer
              uri={previewFile}
              style={styles.previewVideo}
            />
          ) : previewMeta?.type?.startsWith("audio/") ? (
            <AudioAttachmentPlayer uri={previewFile} />
          ) : (
            <View style={styles.previewFileRow}>
              <FileText color={ChatTokens.primary} size={48} strokeWidth={1.8} />
              <Text style={styles.previewFileText}>{previewMeta?.name}</Text>
            </View>
          )}
          {uploading ? (
            <ActivityIndicator
              size="large"
              color={ChatTokens.primary}
              style={{ marginTop: 20 }}
            />
          ) : (
            <View style={styles.previewButtons}>
              <TouchableOpacity
                onPress={() => sendFile(previewFile, previewMeta)}
                style={styles.sendBtn}
              >
                <Text style={styles.sendTxt}>Send file</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setPreviewFile(null);
                  setPreviewMeta(null);
                }}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelTxt}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      <KeyboardAvoidingView
        style={styles.container}
        behavior={
          Platform.OS === "ios"
            ? "padding"
            : Platform.OS === "android"
              ? "height"
              : undefined
        }
        keyboardVerticalOffset={0}
      >
        <ChatHeader
          onBack={() => goBackOrFallback(router)}
          onOpenProfile={() => {
            router.push({
              pathname: "./user",
              params: { phone: receiverId },
            });
          }}
          profilePic={profilePic}
          receiverName={receiverName}
          status={
            receiverTyping
              ? "Typing..."
              : receiverOnline
                ? "Online"
                : presenceLoaded
                  ? `Last seen ${formatLastSeen(receiverLastSeen, now)}`
                  : "Checking status..."
          }
        />

        <FlatList
          ref={flatListRef}
          data={messages}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          keyExtractor={(item, i) =>
            item?._id ? String(item._id) : `message-${i}`
          }
          renderItem={({ item }) => (
            <AnimatedMessage item={item} isMine={item.from === userId} />
          )}
          contentContainerStyle={{
            flexGrow: 1,
            paddingBottom: 14 + insets.bottom,
          }}
          ListEmptyComponent={
            <View style={styles.emptyChatState}>
              {loadingMessages ? (
                <>
                  <ActivityIndicator
                    accessibilityLabel="Loading chat history"
                    color={ChatTokens.primary}
                    size="large"
                  />
                  <Text style={styles.emptyChatText}>
                    Loading chat history…
                  </Text>
                </>
              ) : (
                <Text style={styles.emptyChatText}>
                  {chatLoadError || "No messages yet. Start the conversation."}
                </Text>
              )}
            </View>
          }
          ListHeaderComponent={
            loadingMessages && messages.length > 0 ? (
              <View style={styles.historyLoadingRow}>
                <ActivityIndicator
                  accessibilityLabel="Loading chat history"
                  color={ChatTokens.primary}
                  size="small"
                />
                <Text style={styles.historyLoadingText}>
                  Loading chat history…
                </Text>
              </View>
            ) : null
          }
          onContentSizeChange={() =>
            flatListRef.current?.scrollToEnd({ animated: true })
          }
        />

        <ChatComposer
          attachmentMenuVisible={attachmentMenuVisible}
          disabled={!socketConnected || !userId}
          insetsBottom={insets.bottom}
          onChangeText={handleInputChange}
          onPickDocument={() => {
            setAttachmentMenuVisible(false);
            pickDocument();
          }}
          onPickImage={() => {
            setAttachmentMenuVisible(false);
            pickImage();
          }}
          onSend={sendMessage}
          onToggleAttachments={() =>
            setAttachmentMenuVisible((visible) => !visible)
          }
          value={input}
        />
      </KeyboardAvoidingView>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: ChatTokens.background,
    flex: 1,
  },
  historyLoadingRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    paddingVertical: 12,
  },
  historyLoadingText: {
    color: ChatTokens.muted,
    fontSize: 13,
    marginLeft: 8,
  },
  emptyChatState: {
    alignItems: "center",
    flex: 1,
    gap: 10,
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  emptyChatText: {
    color: ChatTokens.muted,
    fontSize: 14,
    textAlign: "center",
  },
  messageBox: {
    borderRadius: ChatTokens.bubbleRadius,
    marginHorizontal: ChatTokens.pageHorizontal,
    marginVertical: 4,
    maxWidth: "80%",
    padding: ChatTokens.bubblePadding,
  },
  myMessage: {
    alignSelf: "flex-end",
    backgroundColor: ChatTokens.outgoingSurface,
    borderBottomRightRadius: ChatTokens.ownerCornerRadius,
  },
  theirMessage: {
    alignSelf: "flex-start",
    backgroundColor: ChatTokens.incomingSurface,
    borderBottomColor: ChatTokens.border,
    borderBottomLeftRadius: ChatTokens.ownerCornerRadius,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderLeftColor: ChatTokens.border,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightColor: ChatTokens.border,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderTopColor: ChatTokens.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  messageText: {
    color: ChatTokens.text,
    fontSize: 16,
    lineHeight: 22,
  },
  messageFooter: {
    alignItems: "center",
    alignSelf: "flex-end",
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 4,
  },
  timestamp: {
    alignSelf: "flex-end",
    color: ChatTokens.muted,
    fontSize: 12,
    marginTop: 2,
  },
  messageStatusBadge: {
    alignItems: "center",
    borderRadius: 10,
    flexDirection: "row",
    gap: 3,
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  messageStatusText: {
    fontSize: 10,
    fontWeight: "600",
  },
  reactionList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginHorizontal: ChatTokens.pageHorizontal + 4,
    marginTop: -1,
  },
  reactionChip: {
    alignItems: "center",
    backgroundColor: ChatTokens.surface,
    borderColor: ChatTokens.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  reactionChipSelected: {
    backgroundColor: "#E6F4E9",
    borderColor: ChatTokens.primary,
  },
  reactionEmoji: {
    fontSize: 13,
  },
  reactionCount: {
    color: ChatTokens.text,
    fontSize: 11,
    fontWeight: "600",
  },
  actionOverlay: {
    alignItems: "stretch",
    backgroundColor: "rgba(10, 20, 15, 0.42)",
    flex: 1,
    justifyContent: "flex-end",
  },
  actionSheet: {
    backgroundColor: ChatTokens.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  actionHandle: {
    alignSelf: "center",
    backgroundColor: ChatTokens.border,
    borderRadius: 2,
    height: 4,
    marginBottom: 18,
    width: 38,
  },
  actionTitle: {
    color: ChatTokens.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 12,
    textAlign: "center",
  },
  reactionPicker: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  reactionOption: {
    alignItems: "center",
    backgroundColor: ChatTokens.background,
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  reactionOptionEmoji: {
    fontSize: 23,
  },
  actionDivider: {
    backgroundColor: ChatTokens.border,
    height: StyleSheet.hairlineWidth,
    marginVertical: 14,
  },
  messageActionRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
    minHeight: 48,
    paddingHorizontal: 4,
  },
  messageActionText: {
    color: ChatTokens.text,
    fontSize: 15,
    fontWeight: "600",
  },
  deleteActionText: {
    color: "#d64545",
  },
  likeButton: {
    alignItems: "center",
    flexDirection: "row",
    gap: 3,
    justifyContent: "center",
    marginLeft: 4,
    minHeight: ChatTokens.minimumTouchTarget,
    minWidth: ChatTokens.minimumTouchTarget,
  },
  likeCount: {
    color: ChatTokens.muted,
    fontSize: 12,
  },
  likeCountActive: {
    color: ChatTokens.primary,
    fontWeight: "700",
  },
  filePreview: {
    marginTop: 8,
    maxWidth: 260,
  },
  fileInfoRow: {
    alignItems: "center",
    flexDirection: "row",
    marginTop: 8,
  },
  fileText: {
    color: ChatTokens.text,
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
  },
  fileSizeText: {
    color: ChatTokens.muted,
    fontSize: 12,
    marginLeft: 8,
  },
  downloadBtn: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.92)",
    borderColor: ChatTokens.border,
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: "center",
    position: "absolute",
    right: 6,
    top: 6,
    width: 36,
  },
  fileImage: {
    borderRadius: ChatTokens.radiusAttachment,
    height: 180,
    width: 240,
  },
  fileVideo: {
    backgroundColor: "#101412",
    borderRadius: ChatTokens.radiusAttachment,
    height: 200,
    width: 260,
  },
  videoAttachmentError: {
    alignItems: "center",
    backgroundColor: "#101412",
    borderRadius: ChatTokens.radiusAttachment,
    justifyContent: "center",
    minHeight: 96,
    padding: 16,
  },
  videoAttachmentErrorText: {
    color: "#FFFFFF",
    fontSize: 14,
    textAlign: "center",
  },
  audioBtn: {
    alignItems: "center",
    backgroundColor: ChatTokens.outgoingSurface,
    borderColor: ChatTokens.border,
    borderRadius: ChatTokens.radiusAttachment,
    borderWidth: 1,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  fileBox: {
    backgroundColor: ChatTokens.surface,
    borderColor: ChatTokens.border,
    borderRadius: ChatTokens.radiusAttachment,
    borderWidth: 1,
    minWidth: 210,
    padding: 12,
  },
  previewOverlay: {
    alignItems: "center",
    backgroundColor: ChatTokens.surface,
    bottom: 0,
    justifyContent: "center",
    left: 0,
    padding: 24,
    position: "absolute",
    right: 0,
    top: 0,
    zIndex: 999,
  },
  previewHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 18,
    width: "100%",
  },
  previewTitle: {
    color: ChatTokens.text,
    fontSize: 18,
    fontWeight: "700",
  },
  previewClose: {
    alignItems: "center",
    height: ChatTokens.minimumTouchTarget,
    justifyContent: "center",
    width: ChatTokens.minimumTouchTarget,
  },
  previewImage: {
    borderRadius: 12,
    height: 280,
    maxWidth: "100%",
    width: 280,
  },
  previewVideo: {
    backgroundColor: "#101412",
    borderRadius: 12,
    height: 420,
    maxWidth: "100%",
    width: 300,
  },
  previewFileRow: {
    alignItems: "center",
    gap: 12,
    justifyContent: "center",
    minHeight: 150,
    width: "100%",
  },
  previewFileText: {
    color: ChatTokens.text,
    fontSize: 16,
    fontWeight: "600",
    marginTop: 12,
    textAlign: "center",
  },
  previewButtons: {
    flexDirection: "row",
    gap: 12,
    marginTop: 24,
  },
  sendBtn: {
    alignItems: "center",
    backgroundColor: ChatTokens.primary,
    borderRadius: ChatTokens.radiusControl,
    justifyContent: "center",
    minHeight: ChatTokens.minimumTouchTarget,
    minWidth: 124,
    paddingHorizontal: 20,
  },
  sendTxt: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  cancelBtn: {
    alignItems: "center",
    borderColor: ChatTokens.border,
    borderRadius: ChatTokens.radiusControl,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: ChatTokens.minimumTouchTarget,
    minWidth: 104,
    paddingHorizontal: 20,
  },
  cancelTxt: {
    color: ChatTokens.text,
    fontSize: 15,
    fontWeight: "700",
  },
  modalOverlay: {
    alignItems: "center",
    backgroundColor: "rgba(17,24,28,0.42)",
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  modalBox: {
    alignItems: "center",
    backgroundColor: ChatTokens.surface,
    borderRadius: 16,
    padding: 24,
    width: "100%",
  },
  modalTitle: {
    color: ChatTokens.text,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  modalCopy: {
    color: ChatTokens.muted,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
    textAlign: "center",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    width: "100%",
  },
  deleteBtn: {
    backgroundColor: ChatTokens.danger,
  },
  deleteTxt: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  modalCancelBtn: {
    backgroundColor: ChatTokens.surface,
    borderColor: ChatTokens.border,
    borderWidth: 1,
  },
  modalCancelTxt: {
    color: ChatTokens.text,
    fontWeight: "700",
  },
  modalBtn: {
    alignItems: "center",
    borderRadius: ChatTokens.radiusControl,
    justifyContent: "center",
    minHeight: ChatTokens.minimumTouchTarget,
    minWidth: 100,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  zoomContainer: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.95)",
    flex: 1,
    justifyContent: "center",
  },
  zoomImage: {
    borderRadius: 10,
    height,
    width,
  },
  copyToast: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: ChatTokens.primaryPressed,
    borderRadius: 20,
    bottom: 88,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    position: "absolute",
    zIndex: 1000,
  },
  copyToastText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
});
