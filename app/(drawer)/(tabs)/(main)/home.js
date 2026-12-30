import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useContext, useState } from "react";
import { io } from "socket.io-client";
import { Plus } from "lucide-react-native";
import { TabSwipeContext } from "@/components/navigation/TabSwipeContext";
import GroupAvatar from "@/components/groups/GroupAvatar";
import { apiRequest } from "@/services/api";
import { normalizeGroupConversations } from "@/services/groupConversations";
import { formatGroupMemberCount } from "@/services/groupFormatters";
import { ChatTokens } from "@/constants/theme";
import {
  formatLastSeen,
  usePresenceClock,
} from "@/services/presence";
import { refreshUnreadChats } from "@/services/chatUnread";
import {
  loadChatListPreferences,
  saveChatListPreferences,
} from "@/services/chatListPreferences";
import {
  Alert,
  ActivityIndicator,
  FlatList,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const API_URL = Constants.expoConfig.extra.API_URL;

const showChatAlert = (title, message) => {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
};

const formatPresence = (user, now) => {
  if (user.online) return "Online";
  const lastSeen = formatLastSeen(user.lastSeen, now);
  return lastSeen === "Offline" ? lastSeen : `Last seen ${lastSeen}`;
};

export default function Conversations() {
  const [conversations, setConversations] = useState([]);
  const [groupConversations, setGroupConversations] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [chatPreferences, setChatPreferences] = useState({});
  const [ownerPhone, setOwnerPhone] = useState(null);
  const [selectedPhones, setSelectedPhones] = useState(() => new Set());
  const [showArchived, setShowArchived] = useState(false);
  const initialLoadRef = React.useRef(true);
  const longPressTriggeredRef = React.useRef(false);
  const now = usePresenceClock();
  const router = useRouter();
  const swipeInProgressRef = useContext(TabSwipeContext);

  // Fetch conversations for the initial tab load.
  const loadConversations = async () => {
    const isInitialLoad = initialLoadRef.current;
    if (isInitialLoad) setLoadingConversations(true);

    try {
      // read stored value and try to parse (handles both raw strings and JSON)
      const stored = await AsyncStorage.getItem("phoneNumber");
      let phone = null;
      if (stored) {
        try {
          phone = JSON.parse(stored);
        } catch {
          phone = stored;
        }
      }
      if (!phone) return;

      const signedInPhone = String(phone);
      setOwnerPhone(signedInPhone);
      setSelectedPhones(new Set());
      try {
        setChatPreferences(await loadChatListPreferences(signedInPhone));
      } catch (error) {
        console.warn("Could not load local chat preferences:", error.message);
        setChatPreferences({});
      }

      const url = `${API_URL}/conversations/${encodeURIComponent(phone)}`;
      const res = await fetch(url);
      const data = res.ok ? await res.json() : {};
      if (!res.ok) console.log("Failed to fetch conversations:", res.status);

      if (data.success && Array.isArray(data.conversations)) {
        setConversations(data.conversations);
      } else if (!res.ok) {
        setConversations([]);
      }

      try {
        const groupResponse = await apiRequest("/groups");
        setGroupConversations(normalizeGroupConversations(groupResponse.groups));
      } catch (groupError) {
        console.warn("Could not load groups:", groupError.message);
        setGroupConversations([]);
      }
    } catch (error) {
      console.log("Error loading conversations:", error);
    } finally {
      if (isInitialLoad) {
        initialLoadRef.current = false;
        setLoadingConversations(false);
      }
    }
  };

  // Fetch on mount and whenever the screen regains focus.
  useFocusEffect(
    React.useCallback(() => {
      let presenceSocket;
      let cancelled = false;
      loadConversations();
      refreshUnreadChats().catch((error) => {
        console.warn("Could not refresh unread chat count:", error.message);
      });

      const connectPresence = async () => {
        try {
          const stored = await AsyncStorage.getItem("phoneNumber");
          let phone = stored;
          if (stored) {
            try {
              phone = JSON.parse(stored);
            } catch {
              phone = stored;
            }
          }
          if (!phone || cancelled) return;

          presenceSocket = io(API_URL, {
            transports: ["websocket"],
            auth: (callback) => {
              AsyncStorage.getItem("token")
                .then((token) => callback({ token }))
                .catch(() => callback({ token: null }));
            },
          });
          presenceSocket.on("connect", () => {
            presenceSocket.emit("login", phone);
          });
          presenceSocket.on("presenceUpdate", (presence) => {
            if (!presence?.phoneNumber) return;
            setConversations((current) =>
              (Array.isArray(current) ? current : []).map((conversation) =>
                conversation.phone === presence.phoneNumber
                  ? {
                      ...conversation,
                      online: Boolean(presence.online),
                      lastSeen: presence.lastSeen || conversation.lastSeen,
                    }
                  : conversation,
              ),
            );
          });
          presenceSocket.on("userOnline", (phoneNumber) => {
            setConversations((current) =>
              (Array.isArray(current) ? current : []).map((conversation) =>
                conversation.phone === phoneNumber
                  ? { ...conversation, online: true }
                  : conversation,
              ),
            );
          });
          presenceSocket.on("userOffline", (phoneNumber) => {
            setConversations((current) =>
              (Array.isArray(current) ? current : []).map((conversation) =>
                conversation.phone === phoneNumber
                  ? { ...conversation, online: false }
                  : conversation,
              ),
            );
          });
        } catch (error) {
          console.warn("Could not connect to live presence:", error.message);
        }
      };

      connectPresence();
      return () => {
        cancelled = true;
        presenceSocket?.disconnect();
      };
    }, []),
  );

  const updateChatPreferences = async (updates) => {
    if (!ownerPhone) {
      showChatAlert("Chat settings unavailable", "Sign in again and retry.");
      return false;
    }

    const nextPreferences = { ...chatPreferences };
    for (const phone of selectedPhones) {
      const current = nextPreferences[phone] || {};
      nextPreferences[phone] =
        typeof updates === "function"
          ? updates(current)
          : { ...current, ...updates };
    }

    try {
      await saveChatListPreferences(ownerPhone, nextPreferences);
      setChatPreferences(nextPreferences);
      setSelectedPhones(new Set());
      return true;
    } catch (error) {
      console.error("Could not save chat preferences:", error);
      showChatAlert(
        "Could not save",
        "Your chat changes were not saved on this device. Please try again.",
      );
      return false;
    }
  };

  const toggleSelectedChat = (phone) => {
    setSelectedPhones((current) => {
      const next = new Set(current);
      if (next.has(phone)) {
        next.delete(phone);
      } else {
        next.add(phone);
      }
      return next;
    });
  };

  const availablePrivateConversations = conversations.filter((conversation) => {
    const preferences = chatPreferences[conversation.phone] || {};
    if (preferences.deletedAt == null) return true;
    const deletedAt = Number(preferences.deletedAt);
    const lastActivity = Date.parse(conversation.lastAt || "");
    return Number.isFinite(lastActivity) && lastActivity > deletedAt;
  });
  const archivedCount = availablePrivateConversations.filter(
    (conversation) => chatPreferences[conversation.phone]?.archived,
  ).length;
  const visiblePrivateConversations = availablePrivateConversations.filter(
    (conversation) =>
      Boolean(chatPreferences[conversation.phone]?.archived) === showArchived,
  );
  const visibleGroups = groupConversations.filter(
    (group) => Boolean(group.membership?.archived) === showArchived,
  );
  const mainCount = visiblePrivateConversations.length + visibleGroups.length;
  const visibleConversations = [...visiblePrivateConversations, ...visibleGroups].sort(
    (first, second) => {
      const firstPinned =
        first.kind !== "group" && Boolean(chatPreferences[first.phone]?.pinned);
      const secondPinned =
        second.kind !== "group" && Boolean(chatPreferences[second.phone]?.pinned);
      if (firstPinned !== secondPinned) return Number(secondPinned) - Number(firstPinned);

      const firstActivity = Date.parse(
        first.kind === "group" ? first.lastActivityAt || "" : first.lastAt || "",
      );
      const secondActivity = Date.parse(
        second.kind === "group" ? second.lastActivityAt || "" : second.lastAt || "",
      );
      return (Number.isFinite(secondActivity) ? secondActivity : 0) -
        (Number.isFinite(firstActivity) ? firstActivity : 0);
    },
  );

  const allSelectedPinned =
    selectedPhones.size > 0 &&
    [...selectedPhones].every((phone) => chatPreferences[phone]?.pinned);
  const allSelectedMuted =
    selectedPhones.size > 0 &&
    [...selectedPhones].every((phone) => chatPreferences[phone]?.muted);

  const deleteSelectedChats = () => {
    const count = selectedPhones.size;
    const message = `Remove ${count} selected chat${count === 1 ? "" : "s"} from this device? The other person’s copy will not be deleted.`;
    const deleteChats = () => {
      void updateChatPreferences((current) => ({
        ...current,
        deletedAt: Date.now(),
      }));
    };

    if (Platform.OS === "web") {
      if (
        typeof window !== "undefined" &&
        window.confirm(`Delete chats?\n\n${message}`)
      ) {
        deleteChats();
      }
      return;
    }

    Alert.alert(
      "Delete chats?",
      message,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: deleteChats,
        },
      ],
    );
  };

  const defaultAvatar = "https://cdn-icons-png.flaticon.com/512/847/847969.png";

  return (
    <View style={styles.container}>
      {loadingConversations ? (
        <View
          style={styles.loadingState}
          accessibilityLabel="Loading chat history"
          accessibilityRole="progressbar"
        >
          <ActivityIndicator size="large" color="#05a31dff" />
        </View>
      ) : (
        <>
          <View style={styles.listHeader}>
            <View style={styles.viewTabs}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                setShowArchived(false);
                setSelectedPhones(new Set());
              }}
              style={[styles.viewTab, !showArchived && styles.activeViewTab]}
            >
              <Text
                style={[
                  styles.viewTabText,
                  !showArchived && styles.activeViewTabText,
                ]}
              >
                Chats ({mainCount})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                setShowArchived(true);
                setSelectedPhones(new Set());
              }}
              style={[styles.viewTab, showArchived && styles.activeViewTab]}
            >
              <Text
                style={[
                  styles.viewTabText,
                  showArchived && styles.activeViewTabText,
                ]}
              >
                Archived ({archivedCount})
              </Text>
            </TouchableOpacity>
            </View>
            {!showArchived ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => router.push("/(drawer)/(tabs)/groups/new")}
                style={styles.newGroupButton}
              >
                <Plus color={ChatTokens.primary} size={18} strokeWidth={2.4} />
                <Text style={styles.newGroupText}>New group</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {selectedPhones.size > 0 ? (
            <View style={styles.selectionToolbar}>
              <Text style={styles.selectionCount}>
                {selectedPhones.size} selected
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.actionButtons}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() =>
                    void updateChatPreferences({ archived: !showArchived })
                  }
                  style={styles.actionButton}
                >
                  <Text style={styles.actionButtonText}>
                    {showArchived ? "Unarchive" : "Archive"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() =>
                    void updateChatPreferences({ pinned: !allSelectedPinned })
                  }
                  style={styles.actionButton}
                >
                  <Text style={styles.actionButtonText}>
                    {allSelectedPinned ? "Unpin" : "Pin"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() =>
                    void updateChatPreferences({ muted: !allSelectedMuted })
                  }
                  style={styles.actionButton}
                >
                  <Text style={styles.actionButtonText}>
                    {allSelectedMuted ? "Unmute" : "Mute"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={deleteSelectedChats}
                  style={[styles.actionButton, styles.deleteActionButton]}
                >
                  <Text style={styles.deleteActionText}>Delete</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => setSelectedPhones(new Set())}
                  style={styles.actionButton}
                >
                  <Text style={styles.actionButtonText}>Cancel</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          ) : null}

          <FlatList
            data={visibleConversations}
            keyExtractor={(item) => item.key || `private:${item.phone}`}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateText}>
                  {showArchived ? "No archived chats" : "No conversations yet"}
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              if (item.kind === "group") {
                return (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: "/(drawer)/(tabs)/groups/[groupId]", params: { groupId: item.groupId } })}
                    style={styles.row}
                  >
                    <GroupAvatar uri={item.profilePic} size={52} />
                    <View style={styles.conversationDetails}>
                      <View style={styles.nameRow}>
                        <Text numberOfLines={1} style={styles.name}>{item.name}</Text>
                        <Text style={styles.preferenceIndicator}>Group</Text>
                      </View>
                      <Text style={styles.presence}>{formatGroupMemberCount(item.memberCount)}</Text>
                      <Text numberOfLines={1} style={styles.lastMessage}>{item.lastMessagePreview}</Text>
                    </View>
                  </TouchableOpacity>
                );
              }

              const imageSource = item.profilePic ? { uri: item.profilePic } : { uri: defaultAvatar };
              const isSelected = selectedPhones.has(item.phone);
              const preferences = chatPreferences[item.phone] || {};
              return (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  delayLongPress={450}
                  onLongPress={() => {
                    if (swipeInProgressRef.current) return;
                    longPressTriggeredRef.current = true;
                    setSelectedPhones((current) => current.has(item.phone) ? current : new Set([...current, item.phone]));
                  }}
                  onPressIn={() => { longPressTriggeredRef.current = false; }}
                  onPress={() => {
                    if (longPressTriggeredRef.current) { longPressTriggeredRef.current = false; return; }
                    if (swipeInProgressRef.current) return;
                    if (selectedPhones.size > 0) { toggleSelectedChat(item.phone); return; }
                    router.push({ pathname: "/(drawer)/(tabs)/chat", params: { receiverId: item.phone, receiverName: item.name, profilePic: item.profilePic } });
                  }}
                  style={[styles.row, isSelected && styles.selectedRow]}
                >
                  {selectedPhones.size > 0 ? <View style={[styles.selectionMark, isSelected && styles.selectedSelectionMark]}>{isSelected ? <Text style={styles.selectionCheck}>✓</Text> : null}</View> : null}
                  <Image source={imageSource} style={styles.avatar} />
                  <View style={styles.conversationDetails}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={1}>{item.name || item.phone}</Text>
                      {preferences.pinned ? <Text style={styles.preferenceIndicator}>Pinned</Text> : null}
                      {preferences.muted ? <Text style={styles.preferenceIndicator}>Muted</Text> : null}
                    </View>
                    <Text style={[styles.presence, item.online && styles.onlinePresence]}>{formatPresence(item, now)}</Text>
                    <Text style={styles.lastMessage} numberOfLines={1}>{item.lastMessage || (item.lastMessageHasFile ? "📎 File attachment" : "No messages yet")}</Text>
                  </View>
                  {item.unreadCount > 0 ? <View style={styles.badge}><Text style={styles.badgeText}>{item.unreadCount}</Text></View> : null}
                </TouchableOpacity>
              );
            }}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  loadingState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listHeader: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderBottomColor: "#eee",
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  viewTabs: {
    flexDirection: "row",
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  newGroupButton: {
    alignItems: "center",
    flexDirection: "row",
    marginRight: 14,
    minHeight: 44,
    paddingLeft: 8,
  },
  newGroupText: {
    color: ChatTokens.primary,
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 4,
  },
  viewTab: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginRight: 8,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  activeViewTab: {
    borderBottomColor: "#05a31d",
  },
  viewTabText: {
    color: "#777",
    fontSize: 14,
    fontWeight: "600",
  },
  activeViewTabText: {
    color: "#168545",
  },
  selectionToolbar: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 54,
    paddingLeft: 14,
    borderBottomWidth: 1,
    borderColor: "#eee",
  },
  selectionCount: {
    color: "#333",
    fontSize: 13,
    fontWeight: "600",
    marginRight: 10,
  },
  actionButtons: {
    alignItems: "center",
    paddingRight: 8,
  },
  actionButton: {
    backgroundColor: "#eef6ef",
    borderRadius: 16,
    marginRight: 7,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  actionButtonText: {
    color: "#226b30",
    fontSize: 12,
    fontWeight: "600",
  },
  deleteActionButton: {
    backgroundColor: "#fff0f0",
  },
  deleteActionText: {
    color: "#b42318",
    fontSize: 12,
    fontWeight: "600",
  },
  emptyState: {
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 48,
  },
  emptyStateText: {
    color: "#777",
    fontSize: 14,
  },
  row: {
    flexDirection: "row",
    padding: 14,
    borderBottomWidth: 1,
    borderColor: "#eee",
    alignItems: "center",
  },
  selectedRow: {
    backgroundColor: "#f0f8f1",
  },
  selectionMark: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#aab2aa",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 9,
  },
  selectedSelectionMark: {
    backgroundColor: "#168545",
    borderColor: "#168545",
  },
  selectionCheck: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    marginRight: 14,
    backgroundColor: "#ddd",
  },
  conversationDetails: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
  },
  name: { flex: 1, fontSize: 16, fontWeight: "bold" },
  preferenceIndicator: {
    color: "#777",
    fontSize: 10,
  },
  presence: { color: "#777", marginTop: 2, fontSize: 12 },
  onlinePresence: { color: "#168545" },
  lastMessage: { color: "#666", marginTop: 4, fontSize: 13 },
  badge: {
    backgroundColor: "red",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginLeft: 8,
  },
  badgeText: { color: "#fff", fontWeight: "bold" },
});
