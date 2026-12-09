import AsyncStorage from "@react-native-async-storage/async-storage";

const OUTBOX_KEY_PREFIX = "linkapp.chatOutbox.v1:";

function getOutboxKey(receiverId) {
  if (!receiverId) return null;
  return `${OUTBOX_KEY_PREFIX}${encodeURIComponent(String(receiverId))}`;
}

export async function getPendingChatMessages(receiverId) {
  const key = getOutboxKey(receiverId);
  if (!key) return [];

  const stored = await AsyncStorage.getItem(key);
  if (!stored) return [];

  const messages = JSON.parse(stored);
  if (!Array.isArray(messages)) {
    throw new Error("Stored pending messages are not a valid list.");
  }
  return messages;
}

export async function savePendingChatMessages(receiverId, messages) {
  const key = getOutboxKey(receiverId);
  if (!key) return;

  if (messages.length) {
    await AsyncStorage.setItem(key, JSON.stringify(messages));
  } else {
    await AsyncStorage.removeItem(key);
  }
}
