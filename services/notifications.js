import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";

const Notifications =
  Platform.OS !== "web" ? require("expo-notifications") : null;

const NOTIFICATION_CHANNEL = "default";
const EXPO_PUSH_TOKEN_PATTERN = /^(Expo|Exponent)PushToken\[[^\]]+\]$/;
let activeChatId = null;

function isExpoPushToken(token) {
  return (
    typeof token === "string" && EXPO_PUSH_TOKEN_PATTERN.test(token.trim())
  );
}

export function setActiveNotificationChat(chatId) {
  activeChatId = chatId ? String(chatId) : null;
}

export function getActiveNotificationChat() {
  return activeChatId;
}

if (Notifications) {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = notification.request?.content?.data;
      const notificationChatId = data?.senderId || data?.chatId;
      const isOpenChat =
        activeChatId && String(notificationChatId) === activeChatId;

      return {
        shouldShowBanner: !isOpenChat,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      };
    },
  });
}

export async function registerForPushNotificationsAsync() {
  if (!Device.isDevice || !Notifications) return null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL, {
      name: "LinkApp notifications",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#05A31D",
    }).catch((error) => {
      console.warn("Notification channel setup failed:", error);
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  const finalStatus =
    existingStatus === "granted"
      ? existingStatus
      : (await Notifications.requestPermissionsAsync()).status;

  if (finalStatus !== "granted") {
    console.warn("Notifications are not granted.");
    return null;
  }

  try {
    const projectId =
      Constants?.easConfig?.projectId ||
      Constants?.eas?.projectId ||
      Constants?.expoConfig?.eas?.projectId ||
      Constants?.expoConfig?.extra?.eas?.projectId;

    const { data: token } = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );

    if (!isExpoPushToken(token)) {
      console.warn("Expo returned an invalid push token.");
      return null;
    }

    await AsyncStorage.setItem("pushToken", token);
    return token;
  } catch (error) {
    console.error("[Push] Failed to get Expo push token:", error.message || error);
    if (
      error.message?.includes("Expo Go") ||
      error.message?.includes("Development build")
    ) {
      console.error(
        "[Push] Android push tokens require an EAS development build: npx eas-cli@latest build --profile development --platform android",
      );
    }
    return null;
  }
}

async function parseResponse(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function registerPushTokenWithBackend(
  token,
  apiUrl,
  { authToken } = {},
) {
  if (!isExpoPushToken(token)) {
    console.warn("Push token registration skipped: token is invalid.");
    return false;
  }
  if (!apiUrl || !authToken) return false;

  try {
    const response = await fetch(`${apiUrl}/save-token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ expoPushToken: token }),
    });

    const data = await parseResponse(response);
    if (!response.ok || data.success !== true) {
      console.warn("Push token registration was not accepted by the server.");
      return false;
    }
    return true;
  } catch (error) {
    console.warn("Push token registration request failed:", error.message);
    return false;
  }
}

export async function unregisterPushTokenWithBackend(
  token,
  apiUrl,
  { authToken } = {},
) {
  if (!isExpoPushToken(token) || !apiUrl || !authToken) return false;

  try {
    const response = await fetch(`${apiUrl}/remove-token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ expoPushToken: token }),
    });

    const data = await parseResponse(response);
    if (!response.ok || (data.success !== undefined && data.success !== true)) {
      console.warn("Push token removal was not accepted by the server.");
      return false;
    }
    return true;
  } catch (error) {
    console.warn("Push token removal request failed:", error.message);
    return false;
  }
}

export async function registerCurrentDeviceForPush(apiUrl) {
  if (!Notifications || !apiUrl) return false;

  const authToken =
    (await AsyncStorage.getItem("token")) ||
    (await AsyncStorage.getItem("userToken"));
  if (!authToken) return false;

  const pushToken = await registerForPushNotificationsAsync();
  if (!pushToken) return false;

  return registerPushTokenWithBackend(pushToken, apiUrl, { authToken });
}

export async function unregisterCurrentDeviceForPush(apiUrl) {
  if (!Notifications || !apiUrl) return false;

  const [pushToken, authToken] = await Promise.all([
    AsyncStorage.getItem("pushToken"),
    AsyncStorage.getItem("token").then(
      (token) => token || AsyncStorage.getItem("userToken"),
    ),
  ]);

  if (!pushToken || !authToken) return false;

  return unregisterPushTokenWithBackend(pushToken, apiUrl, { authToken });
}
