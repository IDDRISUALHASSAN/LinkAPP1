import AsyncStorage from "@react-native-async-storage/async-storage";
import { usePathname, useRouter } from "expo-router";
import { Send, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  AppState,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { apiRequest, subscribeToAuthState } from "../services/api";
import { getActiveNotificationChat } from "../services/notifications";
import { isChatMutedOnDevice } from "../services/chatListPreferences";
import { emit, onMessage } from "../services/socket";
import { refreshUnreadChats } from "../services/chatUnread";

function readStoredPhone(storedPhone) {
  if (!storedPhone) return null;
  try {
    return JSON.parse(storedPhone);
  } catch {
    return storedPhone;
  }
}

export default function IncomingMessageBanner() {
  const [incoming, setIncoming] = useState(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const isChatRoute = pathname?.includes("/chatfiles/chat") || pathname?.includes("/(drawer)/(tabs)/chat") || pathname?.includes("/groups/");

  useEffect(
    () =>
      subscribeToAuthState((userId) => {
        if (!userId) {
          setIncoming(null);
          setReply("");
          setError("");
        }
      }),
    [],
  );

  useEffect(
    () =>
      onMessage((message) => {
        if (AppState.currentState !== "active" || isChatRoute) return;

        const from = String(message?.from || "");
        if (!from || from === getActiveNotificationChat()) return;

        const messageId = String(message?._id || `${from}-${Date.now()}`);
        const preview =
          message.text?.trim() ||
          (message.fileUrl ? "Sent you a file attachment" : "Sent you a message");

        void (async () => {
          if (await isChatMutedOnDevice(from)) return;

          let ownPhone;
          try {
            ownPhone = readStoredPhone(
              await AsyncStorage.getItem("phoneNumber"),
            );
          } catch (storageError) {
            console.warn("Could not read the signed-in phone number:", storageError);
            return;
          }
          if (!ownPhone || (message.to && String(message.to) !== String(ownPhone))) {
            return;
          }

          setIncoming({
            id: messageId,
            from,
            name: from,
            profilePic: null,
            preview,
          });
          setReply("");
          setError("");

          try {
            const response = await apiRequest(
              `/user-info/${encodeURIComponent(from)}`,
            );
            if (response.user) {
              setIncoming((current) =>
                current?.id === messageId
                  ? {
                      ...current,
                      name: response.user.name || from,
                      profilePic: response.user.profilePic || null,
                    }
                  : current,
              );
            }
          } catch (requestError) {
            console.warn("Could not load message sender details:", requestError);
          }
        })();
      }),
    [isChatRoute],
  );

  const openConversation = () => {
    if (!incoming) return;
    setIncoming(null);
    router.push({
      pathname: "/chatfiles/chat",
      params: {
        receiverId: incoming.from,
        receiverName: incoming.name,
        profilePic: incoming.profilePic || "",
      },
    });
  };

  const sendQuickReply = async () => {
    const text = reply.trim();
    if (!incoming || !text || sending) return;

    let ownPhone;
    try {
      ownPhone = readStoredPhone(await AsyncStorage.getItem("phoneNumber"));
    } catch (storageError) {
      console.error("Could not read the signed-in phone number:", storageError);
      setError("Could not verify your account. Please try again.");
      return;
    }
    if (!ownPhone) {
      setError("Sign in again to reply.");
      return;
    }

    setSending(true);
    setError("");
    const sent = emit("message", {
      from: String(ownPhone),
      to: incoming.from,
      text,
      timestamp: new Date().toISOString(),
    });
    if (!sent) {
      setError("Connection unavailable. Please try again.");
      setSending(false);
      return;
    }

    const senderPhone = incoming.from;
    setIncoming(null);
    setReply("");
    setSending(false);
    try {
      await apiRequest("/messages/mark-read", {
        method: "POST",
        body: JSON.stringify({ from: senderPhone, to: String(ownPhone) }),
      });
      await refreshUnreadChats();
    } catch (requestError) {
      console.warn("Could not update unread messages after quick reply:", requestError);
    }
  };

  if (!incoming || isChatRoute) return null;

  return (
    <View style={[styles.position, { top: insets.top + 58 }]}>
      <View style={styles.card}>
        <View style={styles.header}>
          <Pressable
            style={styles.sender}
            onPress={openConversation}
            accessibilityRole="button"
            accessibilityLabel={`Open conversation with ${incoming.name}`}
          >
            {incoming.profilePic ? (
              <Image source={{ uri: incoming.profilePic }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>
                  {incoming.name.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <View style={styles.senderText}>
              <Text style={styles.title} numberOfLines={1}>
                Message from {incoming.name}
              </Text>
              <Text style={styles.preview} numberOfLines={1}>
                {incoming.preview}
              </Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => setIncoming(null)}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Dismiss message"
          >
            <X size={20} color="#555" />
          </Pressable>
        </View>
        <View style={styles.replyRow}>
          <TextInput
            value={reply}
            onChangeText={setReply}
            onSubmitEditing={sendQuickReply}
            placeholder="Quick reply..."
            placeholderTextColor="#888"
            style={styles.replyInput}
            returnKeyType="send"
            accessibilityLabel="Quick reply message"
          />
          <Pressable
            onPress={sendQuickReply}
            disabled={!reply.trim() || sending}
            style={[
              styles.sendButton,
              (!reply.trim() || sending) && styles.sendButtonDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Send quick reply"
          >
            <Send size={17} color="#fff" />
          </Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  position: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 1000,
    elevation: 20,
  },
  card: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  header: { flexDirection: "row", alignItems: "center" },
  sender: { flex: 1, flexDirection: "row", alignItems: "center" },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 10,
    backgroundColor: "#e9f5eb",
  },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  avatarInitial: { color: "#168545", fontSize: 17, fontWeight: "700" },
  senderText: { flex: 1 },
  title: { color: "#222", fontSize: 14, fontWeight: "700" },
  preview: { color: "#666", fontSize: 13, marginTop: 2 },
  closeButton: { padding: 6, marginLeft: 4 },
  replyRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  replyInput: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    color: "#222",
    backgroundColor: "#f1f2f3",
  },
  sendButton: {
    width: 38,
    height: 38,
    marginLeft: 8,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#05a31d",
  },
  sendButtonDisabled: { opacity: 0.45 },
  error: { color: "#c62828", fontSize: 12, marginTop: 6 },
});
