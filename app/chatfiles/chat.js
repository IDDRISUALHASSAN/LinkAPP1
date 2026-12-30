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
  useWindowDimensions,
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
import {
  apiRequest,
  clearAuth,
  getAuthToken,
  getUploadErrorMessage,
  isAuthError,
  parseUploadResponse,
  uploadWithProgress,
} from "../../services/api";
import {
  getCloudinaryAttachmentUrl,
  getPlayableVideoUrl,
  isSignedCloudinaryUrl,
} from "../../services/media";
import {
  downloadMessageFile,
  getMessageVideoPreviewUrl,
} from "../../services/videos";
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
import {
  readStoredValue,
  resolveChatIdentifier,
} from "../../services/phoneUtils";

const { width, height } = Dimensions.get("window");
const MESSAGE_REACTIONS = ["❤️", "😂", "😮", "😢", "🙏"];
const MESSAGE_SEND_TIMEOUT_MS = 20000;

const isRecipientNotFoundError = (value) =>
  /recipient|receip|receiver|user/i.test(String(value || "")) &&
  /(not found|does not exist|doesn't exist|does not exit|doesn't exit|not exist|unknown|unavailable)/i.test(
    String(value || ""),
  );

const getLikeUserId = (like) => String(like?._id ?? like ?? "");
const matchesPendingMessage = (pending, message) => {
  if (!pending || !message) return false;
  if (message.clientId && pending.clientId === message.clientId) return true;
  if (message.localId && pending.localId === message.localId) return true;

  // Older deployments may acknowledge a saved message without clientId. Match
  // only an outgoing pending item with the same recipient and text so the
  // server copy replaces the optimistic bubble instead of adding a second one.
  if (
    String(pending.from) !== String(message.from) ||
    String(pending.to) !== String(message.to) ||
    pending.text !== message.text ||
    pending.fileUri ||
    message.fileUrl
  ) {
    return false;
  }

  const pendingTime = Date.parse(pending.timestamp || pending.createdAt || "");
  const messageTime = Date.parse(message.timestamp || message.createdAt || "");
  return (
    !Number.isNaN(pendingTime) &&
    !Number.isNaN(messageTime) &&
    Math.abs(pendingTime - messageTime) <= 60_000
  );
};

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
        (item?.clientId &&
          incoming.clientId &&
          item.clientId === incoming.clientId) ||
        (item?.localId &&
          String(item.from) === String(incoming.from) &&
          item.text === incoming.text &&
          (item.timestamp === incoming.timestamp ||
            item.timestamp === incoming.createdAt)),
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

function VideoAttachmentPlayer({ uri, style, messageId }) {
  const playableUri = getPlayableVideoUrl(uri);
  const sourceUri = messageId ? null : playableUri;
  const player = useVideoPlayer(sourceUri ? { uri: sourceUri } : null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [hasSource, setHasSource] = useState(
    () => !messageId && Boolean(playableUri),
  );
  const videoViewRef = useRef(null);
  const isFullscreenRef = useRef(false);
  const loadingRef = useRef(false);
  const lastTapRef = useRef(0);
  const lastFullscreenRequestRef = useRef(0);

  useEffect(() => {
    if (!player) return;

    const subscription = player.addListener("statusChange", (payload) => {
      if (payload.status === "error") {
        setError(payload.error?.message || "Video could not be played.");
        setLoading(false);
      } else if (payload.status === "readyToPlay") {
        setError(null);
        setLoading(false);
        setHasSource(true);
      } else if (payload.status === "loading") {
        setLoading(true);
      }
    });

    return () => subscription?.remove?.();
  }, [player]);

  useEffect(() => {
    if (!player) return undefined;
    const subscription = player.addListener("playToEnd", () => {
      if (isFullscreenRef.current) {
        videoViewRef.current
          ?.exitFullscreen()
          .catch((fullscreenError) => {
            console.warn(
              "Could not exit fullscreen after video playback:",
              fullscreenError,
            );
          });
      }
    });

    return () => subscription?.remove?.();
  }, [player]);

  const toggleFullscreen = async () => {
    if (!videoViewRef.current) return;

    try {
      if (isFullscreenRef.current) {
        await videoViewRef.current.exitFullscreen();
      } else {
        await videoViewRef.current.enterFullscreen();
      }
    } catch (fullscreenError) {
      console.warn("Could not toggle video fullscreen:", fullscreenError);
    }
  };

  const requestFullscreenToggle = () => {
    const now = Date.now();
    if (now - lastFullscreenRequestRef.current < 350) return;
    if (!hasSource && !loadingRef.current) return;
    lastFullscreenRequestRef.current = now;
    void toggleFullscreen();
  };

  const loadAndPlay = async () => {
    if (!player || loadingRef.current) return;

    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const source = error && messageId
        ? await getMessageVideoPreviewUrl(messageId)
        : playableUri;
      if (!source) throw new Error("Video source is unavailable.");

      if (Platform.OS === "web") {
        const videoElement = videoViewRef.current?.nativeRef?.current;
        if (!videoElement) {
          throw new Error("Video player is not ready.");
        }

        videoElement.pause();
        videoElement.setAttribute("src", source);
        await videoElement.play();
      } else {
        await player.replaceAsync({ uri: source });
        player.play();
      }

      setHasSource(true);
    } catch (loadError) {
      setError(loadError?.message || "Video could not be played.");
      setLoading(false);
    } finally {
      loadingRef.current = false;
    }
  };

  const handleTapToLoad = () => {
    const now = Date.now();
    const isDoubleTap = now - lastTapRef.current < 350;
    lastTapRef.current = isDoubleTap ? 0 : now;

    if (isDoubleTap) requestFullscreenToggle();
    if (!hasSource || error) void loadAndPlay();
  };

  const handleFullscreenGesture = () => {
    const now = Date.now();
    const isDoubleTap = now - lastTapRef.current < 350;
    lastTapRef.current = isDoubleTap ? 0 : now;
    if (isDoubleTap) requestFullscreenToggle();
  };

  return (
    <View
      style={[style, styles.videoAttachmentContainer]}
      onTouchEnd={hasSource ? handleFullscreenGesture : undefined}
      onDoubleClick={hasSource ? requestFullscreenToggle : undefined}
    >
      <VideoView
        ref={videoViewRef}
        player={player}
        style={[
          StyleSheet.absoluteFill,
          Platform.OS === "web" && styles.webVideoContent,
        ]}
        onFullscreenEnter={() => {
          isFullscreenRef.current = true;
        }}
        onFullscreenExit={() => {
          isFullscreenRef.current = false;
        }}
        nativeControls
        contentFit="contain"
        playsInline
      />
      {loading && !error ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.videoAttachmentLoading]}
        >
          <ActivityIndicator color="#FFFFFF" />
        </View>
      ) : null}
      {error ? (
        <TouchableOpacity
          style={[StyleSheet.absoluteFill, styles.videoAttachmentError]}
          disabled={loading}
          onPress={handleTapToLoad}
          accessibilityRole="button"
          accessibilityLabel="Retry video attachment"
          accessibilityState={{ disabled: loading }}
        >
          <Text style={styles.videoAttachmentErrorText}>
            {loading ? "Loading video..." : "Tap to retry video"}
          </Text>
        </TouchableOpacity>
      ) : !hasSource ? (
        <TouchableOpacity
          style={[StyleSheet.absoluteFill, styles.videoAttachmentError]}
          onPress={handleTapToLoad}
          accessibilityRole="button"
          accessibilityLabel="Load video"
        >
          <Text style={styles.videoAttachmentErrorText}>Tap to play video</Text>
        </TouchableOpacity>
      ) : null}
    </View>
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

const getMessageAttachmentUri = (item) =>
  item?.videoUrl || item?.imageUrl || item?.audioUrl || item?.fileUrl;

const FileMessage = ({ item, onPreviewImage }) => {
  const { width: windowWidth } = useWindowDimensions();
  const uri = getMessageAttachmentUri(item);
  if (!uri) return null;

  const fileName =
    item.fileName || uri.split("/").pop().split("?")[0] || "file";
  const fileSize = formatFileSize(item.fileSize);

  if (item.videoUrl || isVideo(fileName)) {
    const previewWidth = Math.min(windowWidth * 0.7, 560);
    const filePreviewStyle =
      Platform.OS === "web"
        ? { ...styles.filePreview, maxWidth: previewWidth, width: previewWidth }
        : styles.filePreview;
    const videoStyle =
      Platform.OS === "web"
        ? { ...styles.fileVideo, height: previewWidth * 0.75, width: previewWidth }
        : styles.fileVideo;

    return (
      <View style={filePreviewStyle}>
        <VideoAttachmentPlayer
          uri={uri}
          style={videoStyle}
          messageId={item._id}
        />
        <FileMeta name={fileName} size={fileSize} />
        <DownloadButton uri={uri} fileName={fileName} />
      </View>
    );
  }

  if (isImage(fileName)) {
    return (
      <View style={styles.filePreview}>
        <TouchableOpacity
          onPress={() => onPreviewImage?.(uri)}
          accessibilityRole="button"
          accessibilityLabel={`Preview ${fileName}`}
        >
          <Image source={{ uri }} style={styles.fileImage} resizeMode="cover" />
        </TouchableOpacity>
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
  const chatRecipientId = resolveChatIdentifier(receiverId);
  const API_URL = Constants.expoConfig.extra.API_URL;

  const socketRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const sendTextLockRef = useRef(false);
  const fileSendLockRef = useRef(false);
  const fileBatchLockRef = useRef(false);
  const cancelFileBatchRef = useRef(false);
  const fileUploadCancelRef = useRef(null);
  const retryingMessageIdsRef = useRef(new Set());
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
  const [serverRecipientId, setServerRecipientId] = useState(null);
  const [recipientExists, setRecipientExists] = useState(null);
  const [recipientStatusKey, setRecipientStatusKey] = useState(null);
  const [presenceLoaded, setPresenceLoaded] = useState(false);
  const [receiverTyping, setReceiverTyping] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [socketError, setSocketError] = useState("");
  const presenceEventVersionRef = useRef(0);
  const [uploading, setUploading] = useState(false);
  const [previewFiles, setPreviewFiles] = useState([]);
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
  const recipientStatusReady = recipientStatusKey === chatRecipientId;
  const activeRecipientExists = recipientStatusReady ? recipientExists : null;
  const activeServerRecipientId = recipientStatusReady ? serverRecipientId : null;
  const chatSendRecipientId = activeServerRecipientId || chatRecipientId;
  const lastSeenLabel = formatLastSeen(receiverLastSeen, now);
  const chatStatus =
    !chatRecipientId ||
    (recipientStatusReady && activeRecipientExists === false)
      ? "Recipient unavailable"
      : !recipientStatusReady || !presenceLoaded
        ? "Checking status..."
        : receiverTyping
          ? "Typing..."
          : receiverOnline
            ? "Online"
            : activeRecipientExists !== true
              ? "Status unavailable"
              : lastSeenLabel === "Offline"
                ? "Offline"
                : `Last seen ${lastSeenLabel}`;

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
      await savePendingChatMessages(chatRecipientId, pending);
    } catch (error) {
      console.error("Could not save failed chat message:", error);
    }
  }, [chatRecipientId]);

  const removePendingMessage = useCallback(async (localId) => {
    const timeout = messageSendTimeoutsRef.current.get(localId);
    if (timeout) clearTimeout(timeout);
    messageSendTimeoutsRef.current.delete(localId);
    const pending = pendingMessagesRef.current.filter(
      (message) => message.localId !== localId,
    );
    pendingMessagesRef.current = pending;
    try {
      await savePendingChatMessages(chatRecipientId, pending);
    } catch (error) {
      console.error("Could not update pending chat messages:", error);
    }
  }, [chatRecipientId]);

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
      await savePendingChatMessages(chatRecipientId, pending);
    } catch (error) {
      console.error("Could not save outgoing chat message:", error);
      await markPendingMessageFailed(message.localId);
      return;
    }

    socket.emit("message", {
      clientId: message.clientId || message.localId,
      to: message.to,
      text: message.text,
    });
    const timeout = setTimeout(() => {
      void markPendingMessageFailed(message.localId);
    }, MESSAGE_SEND_TIMEOUT_MS);
    messageSendTimeoutsRef.current.set(message.localId, timeout);
  }, [markPendingMessageFailed, chatRecipientId]);

  useEffect(() => {
    if (!chatRecipientId) return undefined;
    let active = true;
    const sendTimeouts = messageSendTimeoutsRef.current;
    pendingMessagesRef.current = [];
    serverMessagesRef.current = [];

    getPendingChatMessages(chatRecipientId)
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
        return savePendingChatMessages(chatRecipientId, pending);
      })
      .catch((error) => {
        if (active) console.error("Could not restore pending chat messages:", error);
      });

    return () => {
      active = false;
      sendTimeouts.forEach(clearTimeout);
      sendTimeouts.clear();
    };
  }, [chatRecipientId]);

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

  const getLocalPath = async (uri, fileName) => {
    if (!uri.startsWith("content://")) return uri;
    const sourceName = fileName || uri.split("/").pop()?.split("?")[0] || "file";
    const extension = sourceName.includes(".")
      ? sourceName.split(".").pop()
      : "tmp";
    const tempFile = new FileSystem.File(
      FileSystem.Paths.cache,
      `${Date.now()}.${extension}`,
    );
    await new FileSystem.File(uri).copy(tempFile);
    return tempFile.uri;
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images", "videos"],
        allowsMultipleSelection: true,
        selectionLimit: 0,
        quality: 0.7,
      });
      if (!result.canceled && result.assets?.length > 0) {
        const selectedFiles = await Promise.all(
          result.assets.map(async (asset) => {
            const name = asset.fileName || asset.uri.split("/").pop() || "file";
            const uri = await getLocalPath(asset.uri, name);
            const type =
              asset.mimeType ||
              (asset.type === "video" ? "video/mp4" : "image/jpeg");
            return {
              id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
              uri,
              meta: { name, type, size: asset.fileSize, file: asset.file },
            };
          }),
        );
        setPreviewFiles((current) => [...current, ...selectedFiles]);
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
        multiple: true,
      });
      if (!result.canceled) {
        const files = result.assets || (result.uri ? [result] : []);
        const selectedFiles = await Promise.all(
          files.map(async (file) => {
            const name = file.name || file.uri.split("/").pop() || "file";
            const uri = await getLocalPath(file.uri, name);
            const type = file.mimeType || guessMimeTypeFromName(name);
            return {
              id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
              uri,
              meta: { name, type, size: file.size, file: file.file },
            };
          }),
        );
        setPreviewFiles((current) => [...current, ...selectedFiles]);
      }
    } catch (err) {
      console.error("pickDocument error:", err);
      Alert.alert("Error", "Could not pick file.");
    }
  };

  const sendFile = useCallback(async (fileUri, meta = {}, existingMessage = null, preservePreview = false) => {
    const uploadRecipientId = activeServerRecipientId || chatRecipientId;
    if (activeRecipientExists !== true || !uploadRecipientId) {
      Alert.alert(
        "Recipient unavailable",
        "This chat recipient could not be found. Return to the chat list and try again.",
      );
      return false;
    }
    if (fileSendLockRef.current) return false;
    fileSendLockRef.current = true;

    let token;
    try {
      token = await getAuthToken();
    } catch (storageError) {
      fileSendLockRef.current = false;
      console.error("Could not read auth session:", storageError);
      Alert.alert("Sign in required", "Please sign in before sending files.");
      return false;
    }

    if (!token) {
      fileSendLockRef.current = false;
      Alert.alert(
        "Sign in required",
        "Your session is missing or expired. Please sign in before sending files.",
        [{ text: "Sign in", onPress: () => router.replace("/") }],
      );
      return false;
    }

    // Create or reuse a pending message for retry support
    const localId =
      existingMessage?.localId ||
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const safeMeta = meta || {};
    const name = safeMeta.name || fileUri.split("/").pop() || "file";
    const type = safeMeta.type || guessMimeTypeFromName(name);

    if (!existingMessage) {
      const pendingMsg = {
        localId,
        from: userId,
        to: uploadRecipientId,
        text: `📎 ${name}`,
        timestamp: new Date().toISOString(),
        localStatus: "sending",
        clientId: localId,
        fileUri,
        fileMeta: {
          name,
          type,
          size: safeMeta.size,
        },
      };
      setMessages((prev) => upsertMessage(prev, pendingMsg));
      const pending = [...pendingMessagesRef.current, pendingMsg];
      pendingMessagesRef.current = pending;
      try {
        await savePendingChatMessages(chatRecipientId, pending);
      } catch (error) {
        console.error("Could not save outgoing file message:", error);
        await markPendingMessageFailed(localId);
        Alert.alert(
          "Message not saved",
          "This file could not be stored on your device. Please try again.",
        );
        fileSendLockRef.current = false;
        return false;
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
        await savePendingChatMessages(chatRecipientId, pending);
      } catch (error) {
        console.error("Could not save outgoing file message:", error);
      }
    }

    try {
      setUploading(true);
      const formData = new FormData();
      formData.append("to", uploadRecipientId);
      formData.append("text", `📎 ${name}`);
      formData.append("clientId", localId);
      if (Platform.OS === "web") {
        let browserFile = safeMeta.file;
        if (!browserFile) {
          const fileResponse = await fetch(fileUri);
          if (!fileResponse.ok) {
            throw new Error("Could not read the selected file.");
          }
          browserFile = await fileResponse.blob();
        }
        // Convert Blob to File so FormData can attach a filename.
        if (browserFile instanceof Blob && (!browserFile.name || browserFile.name !== name)) {
          browserFile = new File([browserFile], name, { type });
        }
        formData.append("file", browserFile, name);
      } else {
        formData.append("file", { uri: fileUri, name, type });
      }

      const { data } =
        Platform.OS === "web"
          ? await (async () => {
              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 60_000);
              let res;
              let text = "";
              try {
                res = await fetch(`${API_URL}/messages/send-file`, {
                  method: "POST",
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                  body: formData,
                  signal: controller.signal,
                });
                text = await res.text();
              } catch (error) {
                if (error?.name === "AbortError") {
                  const timeoutError = new Error(
                    "Upload timed out. Please try again.",
                  );
                  timeoutError.code = "UPLOAD_TIMEOUT";
                  throw timeoutError;
                }
                throw error;
              } finally {
                clearTimeout(timeoutId);
              }

              const responseData = parseUploadResponse(text);
              if (!res.ok) {
                const requestError = new Error(
                  getUploadErrorMessage(res.status, responseData),
                );
                requestError.status = res.status;
                requestError.data = responseData;
                throw requestError;
              }

              return { data: responseData };
            })()
          : await uploadWithProgress(
              formData,
              undefined,
              fileUploadCancelRef,
              "/messages/send-file",
            );

      if (data?.success === false) {
        throw new Error(data.message || "Upload failed");
      }

      const pending = pendingMessagesRef.current.filter(
        (message) => message.localId !== localId,
      );
      pendingMessagesRef.current = pending;
      setMessages((prev) => {
        const withoutPending = prev.filter((message) => message.localId !== localId);
        return data?.message ? upsertMessage(withoutPending, data.message) : withoutPending;
      });
      try {
        await savePendingChatMessages(chatRecipientId, pending);
      } catch (error) {
        console.error("Could not update pending messages:", error);
      }
      if (!preservePreview) setPreviewFiles([]);
      return true;
    } catch (err) {
      console.error("sendFile error:", err);
      const wasCancelled = err?.code === "UPLOAD_ABORTED";
      if (wasCancelled) {
        await removePendingMessage(localId);
        setMessages((current) =>
          current.filter((message) => message.localId !== localId),
        );
      } else {
        await markPendingMessageFailed(localId);
      }
      const serverMessage =
        err?.message || err?.data?.message || "Error uploading file";
      if (__DEV__) {
        console.warn("File upload recipient details:", {
          recipient: uploadRecipientId,
          originalRecipient: receiverId,
          canonicalRecipient: chatRecipientId,
          serverRecipient: activeServerRecipientId,
          status: err?.status,
          message: serverMessage,
        });
      }
      if (err?.status === 401) {
        await clearAuth();
        Alert.alert(
          "Session expired",
          "Please sign in again before sending files.",
          [{ text: "Sign in", onPress: () => router.replace("/") }],
        );
      } else if (err?.code === "UPLOAD_ABORTED") {
        Alert.alert("Upload cancelled", "The file was not sent.");
      } else if (isRecipientNotFoundError(serverMessage)) {
        setChatLoadError("This chat recipient could not be found.");
        Alert.alert(
          "Recipient unavailable",
          "This number is not registered for file messaging. Refresh the chat and try again.",
        );
      } else {
        Alert.alert("Upload failed", serverMessage);
      }
      return false;
    } finally {
      fileUploadCancelRef.current = null;
      fileSendLockRef.current = false;
      setUploading(false);
    }
  }, [
    userId,
    receiverId,
    chatRecipientId,
    activeServerRecipientId,
    activeRecipientExists,
    API_URL,
    markPendingMessageFailed,
    removePendingMessage,
  ]);

  const sendSelectedFiles = async () => {
    if (fileBatchLockRef.current || !previewFiles.length) return;
    fileBatchLockRef.current = true;
    cancelFileBatchRef.current = false;
    try {
      for (const selectedFile of previewFiles) {
        if (cancelFileBatchRef.current) break;
        const sent = await sendFile(
          selectedFile.uri,
          selectedFile.meta,
          null,
          true,
        );
        if (!sent) break;
        setPreviewFiles((current) =>
          current.filter((file) => file.id !== selectedFile.id),
        );
      }
    } finally {
      fileBatchLockRef.current = false;
      cancelFileBatchRef.current = false;
    }
  };

  const retryMessage = useCallback(async (message) => {
    if (message?.localStatus !== "failed" || !message.localId) return;
    if (retryingMessageIdsRef.current.has(message.localId)) return;

    retryingMessageIdsRef.current.add(message.localId);
    try {
      if (message.fileUri) {
        // Retry file upload with the original clientId for idempotency.
        await sendFile(message.fileUri, message.fileMeta || {}, message);
      } else {
        // Retry text with the original clientId; the server returns the
        // existing record if the first attempt was already persisted.
        await transmitPendingMessage(message);
      }
    } finally {
      retryingMessageIdsRef.current.delete(message.localId);
    }
  }, [transmitPendingMessage, sendFile]);

  useEffect(() => {
    const loadUser = async () => {
      const [[, storedPhone], [, storedUserId]] =
        await AsyncStorage.multiGet(["phoneNumber", "userId"]);
      const currentUserPhone = resolveChatIdentifier(readStoredValue(storedPhone));
      if (currentUserPhone) setUserId(currentUserPhone);
      if (storedUserId) setAuthenticatedUserId(readStoredValue(storedUserId));
    };
    loadUser();
  }, []);

  useEffect(() => {
    if (!chatRecipientId || !userId) return undefined;

    const receiverKey = String(chatRecipientId);
    const resetMessagesTimeout = setTimeout(() => {
      pendingMessagesRef.current = [];
      serverMessagesRef.current = [];
      setMessages([]);
    }, 0);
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
      clearTimeout(resetMessagesTimeout);
      if (draftSaveTimeoutRef.current) {
        clearTimeout(draftSaveTimeoutRef.current);
      }
      if (draftReceiverRef.current === receiverKey) {
        void saveChatDraft(receiverKey, latestInputRef.current);
      }
    };
  }, [chatRecipientId, userId]);

  useEffect(() => {
    if (!draftLoadedRef.current || !chatRecipientId) return undefined;
    latestInputRef.current = input;

    if (draftSaveTimeoutRef.current) {
      clearTimeout(draftSaveTimeoutRef.current);
    }
    draftSaveTimeoutRef.current = setTimeout(() => {
      void saveChatDraft(chatRecipientId, input);
    }, 400);

    return () => {
      if (draftSaveTimeoutRef.current) {
        clearTimeout(draftSaveTimeoutRef.current);
      }
    };
  }, [input, chatRecipientId]);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener(
      "change",
      (nextState) => {
        if (nextState !== "active" && draftLoadedRef.current && chatRecipientId) {
          void saveChatDraft(chatRecipientId, latestInputRef.current);
        }
      },
    );

    return () => appStateSubscription.remove();
  }, [chatRecipientId]);

  useEffect(() => {
    let active = true;
    if (!chatRecipientId) return undefined;
    const requestPresenceVersion = presenceEventVersionRef.current;

    fetch(`${API_URL}/user-info/${encodeURIComponent(chatRecipientId)}`)
      .then((response) => {
        if (!response.ok) {
          const error = new Error(`Presence request failed (${response.status})`);
          error.status = response.status;
          throw error;
        }
        return response.json();
      })
      .then((data) => {
        if (!active) return;
        setPresenceLoaded(true);
        setRecipientStatusKey(chatRecipientId);
        if (!data.success || !data.user) {
          setServerRecipientId(null);
          if (requestPresenceVersion === presenceEventVersionRef.current) {
            setRecipientExists(false);
            setReceiverOnline(false);
            setReceiverLastSeen(null);
            setChatLoadError("This chat recipient could not be found.");
          }
          return;
        }
        setRecipientExists(true);
        setServerRecipientId(
          data.user.PhoneNumber || data.user.phoneNumber || chatRecipientId,
        );
        if (requestPresenceVersion !== presenceEventVersionRef.current) return;
        setReceiverOnline(Boolean(data.user.online));
        setReceiverLastSeen(data.user.lastSeen || null);
      })
      .catch((error) => {
        if (active) {
          console.warn("Could not load user presence:", error.message);
          setPresenceLoaded(true);
          setRecipientStatusKey(chatRecipientId);
          setServerRecipientId(null);
          if (requestPresenceVersion === presenceEventVersionRef.current) {
            setRecipientExists(null);
            setReceiverOnline(false);
            setReceiverLastSeen(null);
            if (error.status === 404) {
              setRecipientExists(false);
              setChatLoadError("This chat recipient could not be found.");
            }
          }
        }
      });

    return () => {
      active = false;
    };
  }, [API_URL, chatRecipientId]);

  useEffect(() => {
    if (!userId || !chatRecipientId) return;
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
    setActiveNotificationChat(chatRecipientId);
    const newSocket = io(`${API_URL}`, {
      transports: ["websocket"],
      auth: (callback) => {
        getAuthToken()
          .then((token) => callback({ token }))
          .catch((error) => {
            console.error("Could not read auth token for chat socket:", error);
            callback({ token: null });
          });
      },
    });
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
          chatWith: chatRecipientId,
        });
        newSocket.emit("loadHistory", { from: userId, to: chatRecipientId });
      } else {
        newSocket.emit("leaveChat", { phoneNumber: userId });
      }
    };

    newSocket.on("connect", () => {
      setSocketConnected(true);
      setSocketError("");
      newSocket.emit("login", userId);
      sendPresence(AppState.currentState === "active");
    });
    newSocket.on("disconnect", () => setSocketConnected(false));
    newSocket.on("connect_error", (error) => {
      if (!active) return;
      console.error("Chat socket connection failed:", error.message);
      setSocketConnected(false);
      setSocketError(
        error.message === "Unauthorized"
          ? "Chat authentication failed. Sign in again to send messages."
          : "Chat connection failed. Check your internet connection and retry.",
      );
    });

    const updatePresence = ({ phoneNumber, online, lastSeen }) => {
      if (String(phoneNumber) !== String(chatRecipientId)) return;
      presenceEventVersionRef.current += 1;
      setRecipientExists(true);
      setRecipientStatusKey(chatRecipientId);
      setReceiverOnline(Boolean(online));
      setReceiverLastSeen(lastSeen || null);
      setPresenceLoaded(true);
    };

    newSocket.on("presenceUpdate", updatePresence);
    newSocket.on("userOnline", (phoneNumber) => {
      if (String(phoneNumber) === String(chatRecipientId)) {
        presenceEventVersionRef.current += 1;
        setRecipientExists(true);
        setRecipientStatusKey(chatRecipientId);
        setReceiverOnline(true);
        setPresenceLoaded(true);
      }
    });
    newSocket.on("userOffline", (phoneNumber) => {
      if (String(phoneNumber) === String(chatRecipientId)) {
        presenceEventVersionRef.current += 1;
        setRecipientExists(true);
        setRecipientStatusKey(chatRecipientId);
        setReceiverOnline(false);
        setReceiverLastSeen(new Date().toISOString());
        setPresenceLoaded(true);
      }
    });
    newSocket.on("typing", ({ from, isTyping }) => {
      if (String(from) === String(chatRecipientId)) {
        setReceiverTyping(Boolean(isTyping));
      }
    });
    newSocket.on("stopTyping", ({ from }) => {
      if (String(from) === String(chatRecipientId)) setReceiverTyping(false);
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
      void savePendingChatMessages(chatRecipientId, pending).catch((error) => {
        console.error("Could not reconcile pending chat messages:", error);
      });
      setTimeout(
        () => flatListRef.current?.scrollToEnd({ animated: false }),
        100,
      );
      apiRequest("/messages/mark-read", {
        method: "POST",
        body: JSON.stringify({ from: chatRecipientId, to: userId }),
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
      if (String(msg?.from) === String(chatRecipientId)) {
        apiRequest("/messages/mark-read", {
          method: "POST",
          body: JSON.stringify({ from: chatRecipientId, to: userId }),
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

    newSocket.on("messageError", (payload) => {
      const safePayload = payload || {};
      const clientId = safePayload.clientId;
      const serverMessage =
        [safePayload.message, safePayload.error, safePayload.data?.message].find(
          (value) => typeof value === "string" && value.trim(),
        )?.trim() || "";
      if (!clientId) return;
      const pending = pendingMessagesRef.current.find(
        (item) => item.clientId === clientId || item.localId === clientId,
      );
      if (!pending) return;

      const recipientMissing = isRecipientNotFoundError(serverMessage);
      if (__DEV__) {
        console.warn("Chat message rejected by server:", {
          clientId,
          recipient: chatRecipientId,
          code: safePayload.code,
          status: safePayload.status,
          message: serverMessage,
        });
      }
      void markPendingMessageFailed(pending.localId);
      if (recipientMissing) {
        setRecipientStatusKey(chatRecipientId);
        setRecipientExists(false);
        setChatLoadError("This chat recipient could not be found.");
      }
      Alert.alert(
        recipientMissing ? "Recipient unavailable" : "Message not sent",
        recipientMissing
          ? "This number is no longer registered. Return to the chat list and refresh your contacts."
          : serverMessage || "Please try again.",
      );
    });

    newSocket.on(
      "messageDelivered",
      ({ messageId, clientId, status, deliveredAt } = {}) => {
        if (!messageId && !clientId) return;
        const deliveredAtValue = deliveredAt || new Date().toISOString();
        const acknowledged = pendingMessagesRef.current.find(
          (message) =>
            (clientId && message.clientId === clientId) ||
            (messageId && String(message._id) === String(messageId)),
        );
        if (acknowledged) {
          const timeout = messageSendTimeoutsRef.current.get(acknowledged.localId);
          if (timeout) clearTimeout(timeout);
          messageSendTimeoutsRef.current.delete(acknowledged.localId);
          void removePendingMessage(acknowledged.localId);
        }
        setMessages((prev) =>
          prev.map((message) =>
            (messageId && String(message._id) === String(messageId)) ||
            (clientId && message.clientId === clientId)
              ? {
                  ...message,
                  ...(messageId ? { _id: messageId } : {}),
                  status: status || "delivered",
                  deliveredAt: deliveredAtValue,
                  localStatus: undefined,
                  read: Boolean(message.read),
                }
              : message,
          ),
        );
      },
    );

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
        setActiveNotificationChat(chatRecipientId);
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
      newSocket.emit("stopTyping", { from: userId, to: chatRecipientId });
      newSocket.emit("leaveChat", { phoneNumber: userId });
      setActiveNotificationChat(null);
      setSocketConnected(false);
      appStateListener.remove();
      newSocket.disconnect();
    };
  }, [
    API_URL,
    userId,
    chatRecipientId,
    authenticatedUserId,
    markPendingMessageFailed,
    removePendingMessage,
  ]);

  const confirmDelete = (message) => {
    setMessageActions(null);
    setDeleteModal({ visible: true, message });
  };
  const deleteMessage = async () => {
    try {
      const msgId = deleteModal.message?._id;
      if (!msgId) return;

      const token = await getAuthToken();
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
    const text = input.trim();
    if (!text || sendTextLockRef.current) return;
    if (activeRecipientExists !== true || !chatSendRecipientId) {
      Alert.alert(
        "Recipient unavailable",
        "This number is no longer registered. Return to the chat list and refresh your conversations.",
      );
      return;
    }
    if (!socketRef.current?.connected || !userId) return;

    sendTextLockRef.current = true;
    clearTimeout(typingTimeoutRef.current);
    socketRef.current.emit("stopTyping", { from: userId, to: chatRecipientId });
    const localId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const msg = {
      localId,
      clientId: localId,
      from: userId,
      to: chatSendRecipientId,
      text,
      timestamp: new Date().toISOString(),
      localStatus: "sending",
    };
    setMessages((prev) => upsertMessage(prev, msg));
    const pending = [...pendingMessagesRef.current, msg];
    pendingMessagesRef.current = pending;
    try {
      await savePendingChatMessages(chatRecipientId, pending);
    } catch (error) {
      console.error("Could not save outgoing chat message:", error);
      await markPendingMessageFailed(msg.localId);
      sendTextLockRef.current = false;
      Alert.alert(
        "Message not saved",
        "This message could not be stored on your device. Please try again.",
      );
      return;
    }

    latestInputRef.current = "";
    setInput("");
    void clearChatDraft(chatRecipientId);
    try {
      await transmitPendingMessage(msg);
    } finally {
      sendTextLockRef.current = false;
    }
  };

  const handleInputChange = (text) => {
    latestInputRef.current = text;
    setInput(text);
    if (!socketRef.current?.connected || !userId) return;

    if (text.trim()) {
      socketRef.current.emit("typing", {
        from: userId,
        to: chatRecipientId,
        isTyping: true,
      });
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socketRef.current?.emit("stopTyping", {
          from: userId,
          to: chatRecipientId,
        });
      }, 1500);
    } else {
      clearTimeout(typingTimeoutRef.current);
      socketRef.current.emit("stopTyping", { from: userId, to: chatRecipientId });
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
    const uri = getMessageAttachmentUri(item);
    if (uri) return;
    if (item.text) copyToClipboard(item.text);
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
          {getMessageAttachmentUri(item) ? (
            <FileMessage
              item={item}
              onPreviewImage={(uri) => setImageModal({ visible: true, uri })}
            />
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

      {previewFiles.length > 0 && (
        <View style={styles.previewOverlay}>
          <View style={styles.previewHeader}>
            <Text style={styles.previewTitle}>
              {previewFiles.length === 1
                ? "Send file"
                : `Send ${previewFiles.length} files`}
            </Text>
            <TouchableOpacity
              accessibilityLabel={uploading ? "Cancel file uploads" : "Close file preview"}
              accessibilityRole="button"
              onPress={() => {
                if (fileBatchLockRef.current) {
                  cancelFileBatchRef.current = true;
                }
                if (uploading) {
                  fileUploadCancelRef.current?.abort();
                }
                setPreviewFiles([]);
              }}
              style={styles.previewClose}
            >
              <X color={ChatTokens.text} size={21} strokeWidth={2} />
            </TouchableOpacity>
          </View>
          {previewFiles[0].meta?.type?.startsWith("image/") ? (
            <Image
              source={{ uri: previewFiles[0].uri }}
              style={styles.previewImage}
              resizeMode="cover"
            />
          ) : previewFiles[0].meta?.type?.startsWith("video/") ? (
            <VideoAttachmentPlayer
              uri={previewFiles[0].uri}
              style={styles.previewVideo}
            />
          ) : previewFiles[0].meta?.type?.startsWith("audio/") ? (
            <AudioAttachmentPlayer uri={previewFiles[0].uri} />
          ) : (
            <View style={styles.previewFileRow}>
              <FileText color={ChatTokens.primary} size={48} strokeWidth={1.8} />
              <Text style={styles.previewFileText}>{previewFiles[0].meta?.name}</Text>
            </View>
          )}
          {previewFiles.length > 1 ? (
            <Text numberOfLines={3} style={styles.previewFileText}>
              + {previewFiles.length - 1} more:{" "}
              {previewFiles.slice(1).map((file) => file.meta?.name).join(", ")}
            </Text>
          ) : null}
          {uploading ? (
            <ActivityIndicator
              size="large"
              color={ChatTokens.primary}
              style={{ marginTop: 20 }}
            />
          ) : (
            <View style={styles.previewButtons}>
              <TouchableOpacity
                onPress={sendSelectedFiles}
                style={styles.sendBtn}
              >
                <Text style={styles.sendTxt}>
                  Send {previewFiles.length}{" "}
                  {previewFiles.length === 1 ? "file" : "files"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setPreviewFiles([]);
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
              params: { phone: chatRecipientId },
            });
          }}
          profilePic={profilePic}
          receiverName={receiverName}
          status={
            chatStatus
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
                  {chatLoadError ||
                    (!chatRecipientId || activeRecipientExists !== true
                      ? "This chat recipient could not be found."
                      : "No messages yet. Start the conversation.")}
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
          attachmentsDisabled={!chatRecipientId || activeRecipientExists !== true}
          disabled={
            !socketConnected ||
            !userId ||
            !chatRecipientId ||
            activeRecipientExists !== true
          }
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
        {socketError ? (
          <Text accessibilityRole="alert" style={styles.socketError}>
            {socketError}
          </Text>
        ) : null}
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
  socketError: {
    backgroundColor: ChatTokens.surface,
    color: "#B42318",
    fontSize: 13,
    paddingHorizontal: ChatTokens.pageHorizontal,
    paddingVertical: 8,
    textAlign: "center",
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
  videoAttachmentContainer: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    position: "relative",
  },
  webVideoContent: {
    objectPosition: "center center",
  },
  videoAttachmentLoading: {
    alignItems: "center",
    backgroundColor: "rgba(16, 20, 18, 0.65)",
    justifyContent: "center",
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
