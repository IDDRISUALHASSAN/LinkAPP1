import AsyncStorage from "@react-native-async-storage/async-storage";

const DRAFT_KEY_PREFIX = "linkapp.chatDraft.v1:";

export function getChatDraftKey(receiverId) {
  if (!receiverId) return null;
  return `${DRAFT_KEY_PREFIX}${encodeURIComponent(String(receiverId))}`;
}

export async function getChatDraft(receiverId) {
  const key = getChatDraftKey(receiverId);
  if (!key) return "";

  try {
    return (await AsyncStorage.getItem(key)) || "";
  } catch (error) {
    console.warn("Could not load chat draft:", error?.message || error);
    return "";
  }
}

export async function saveChatDraft(receiverId, text) {
  const key = getChatDraftKey(receiverId);
  if (!key) return;

  try {
    const value = String(text || "");
    if (value.trim()) {
      await AsyncStorage.setItem(key, value);
    } else {
      await AsyncStorage.removeItem(key);
    }
  } catch (error) {
    console.warn("Could not save chat draft:", error?.message || error);
  }
}

export async function clearChatDraft(receiverId) {
  const key = getChatDraftKey(receiverId);
  if (!key) return;

  try {
    await AsyncStorage.removeItem(key);
  } catch (error) {
    console.warn("Could not clear chat draft:", error?.message || error);
  }
}
