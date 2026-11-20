import { useState, useEffect, useCallback, useRef } from "react";
import { AppState } from "react-native";
import { useRouter } from "expo-router";
import {
  isAuthError,
  clearAuth,
  subscribeToAuthState,
} from "../services/api";
import {
  countUnreadNotifications,
  markAllNotificationsRead,
} from "../services/notificationsApi";
import {
  disconnectSocket,
  initSocket,
  onMessage,
  onNotification,
} from "../services/socket";
import {
  refreshUnreadChats,
  resetUnreadChats,
} from "../services/chatUnread";
import {
  setUnreadCount as setGlobalUnreadCount,
  incrementUnread as incrementGlobalUnread,
  resetUnread as resetGlobalUnread,
  useUnreadCount as useGlobalUnreadCount,
} from "../services/unreadStore";
import AsyncStorage from "@react-native-async-storage/async-storage";

const isNetworkFailure = (error) =>
  /network error|timed out|failed to fetch/i.test(error?.message || "");

export default function useNotifications() {
  const router = useRouter();
  const notificationUnsubscribeRef = useRef(null);
  const [socketReady, setSocketReady] = useState(false);

  const handleAuthError = useCallback(async () => {
    disconnectSocket();
    resetGlobalUnread();
    resetUnreadChats();
    await clearAuth();
    router.replace("/(screens)");
  }, [router]);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem("token");
      if (!token) return;

      const data = await countUnreadNotifications();
      const count = data.count || data.unreadCount || data.unread || 0;
      setGlobalUnreadCount(count);
    } catch (err) {
      if (isAuthError(err)) {
        await handleAuthError();
      } else if (!isNetworkFailure(err)) {
        console.error("Unread count error:", err);
      }
    }
  }, [handleAuthError]);

  const markAllRead = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem("token");
      if (!token) return;

      await markAllNotificationsRead();
      resetGlobalUnread();
    } catch (err) {
      if (isAuthError(err)) {
        await handleAuthError();
      } else {
        console.error("Mark all read error:", err);
      }
    }
  }, [handleAuthError]);

  const initSocketConnection = useCallback(async () => {
    const storedPhone = await AsyncStorage.getItem("phoneNumber");
    let phoneNumber = storedPhone;
    if (storedPhone) {
      try {
        phoneNumber = JSON.parse(storedPhone);
      } catch {
        phoneNumber = storedPhone;
      }
    }
    if (!phoneNumber) {
      setSocketReady(false);
      return;
    }

    initSocket(phoneNumber);
    setSocketReady(true);
  }, []);

  const fetchUnreadChats = useCallback(async () => {
    try {
      await refreshUnreadChats();
    } catch (err) {
      if (isAuthError(err)) {
        await handleAuthError();
      } else if (!isNetworkFailure(err)) {
        console.error("Unread chat count error:", err);
      }
    }
  }, [handleAuthError]);

  useEffect(() => {
    notificationUnsubscribeRef.current = onNotification(() => {
      incrementGlobalUnread();
      fetchUnreadCount();
    });
    const messageUnsubscribe = onMessage(() => {
      fetchUnreadChats();
    });

    const unsubscribeAuthState = subscribeToAuthState((userId) => {
      if (userId) {
        initSocketConnection();
        fetchUnreadCount();
        fetchUnreadChats();
      } else {
        disconnectSocket();
        resetGlobalUnread();
        resetUnreadChats();
        setSocketReady(false);
      }
    });

    fetchUnreadCount();
    fetchUnreadChats();

    // eslint-disable-next-line react-hooks/set-state-in-effect
    initSocketConnection();

    const appStateListener = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        fetchUnreadCount();
        fetchUnreadChats();
        initSocketConnection();
      }
    });

    return () => {
      appStateListener.remove();
      unsubscribeAuthState();
      messageUnsubscribe();
      notificationUnsubscribeRef.current?.();
      notificationUnsubscribeRef.current = null;
    };
  }, [fetchUnreadChats, fetchUnreadCount, initSocketConnection]);

  return {
    unreadCount: useGlobalUnreadCount(),
    fetchUnreadCount,
    markAllRead,
    socketReady,
  };
}
