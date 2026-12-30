import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY_PREFIX = "@linkapp/chat-list-preferences:";

function getStorageKey(phoneNumber) {
  return `${STORAGE_KEY_PREFIX}${encodeURIComponent(String(phoneNumber))}`;
}

function parseStoredPhone(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (parsed == null || typeof parsed === "object" || typeof parsed === "boolean") {
      return null;
    }
    return typeof parsed === "string" ? parsed.trim() || null : value.trim();
  } catch {
    return value.trim() || null;
  }
}

export async function loadChatListPreferences(phoneNumber) {
  if (!phoneNumber) return {};
  const stored = await AsyncStorage.getItem(getStorageKey(phoneNumber));
  if (!stored) return {};

  const preferences = JSON.parse(stored);
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) {
    throw new Error("Stored chat preferences have an invalid format.");
  }
  return preferences;
}

export async function saveChatListPreferences(phoneNumber, preferences) {
  if (!phoneNumber) throw new Error("A signed-in phone number is required.");
  await AsyncStorage.setItem(
    getStorageKey(phoneNumber),
    JSON.stringify(preferences),
  );
}

export async function isChatMutedOnDevice(chatId) {
  try {
    if (!chatId) return false;
    const ownPhone = parseStoredPhone(await AsyncStorage.getItem("phoneNumber"));
    if (!ownPhone) return false;
    const preferences = await loadChatListPreferences(ownPhone);
    return preferences[String(chatId)]?.muted === true;
  } catch (error) {
    console.warn("Could not read local chat mute preference:", error.message);
    return false;
  }
}
