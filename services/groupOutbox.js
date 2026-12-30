import AsyncStorage from "@react-native-async-storage/async-storage";

const PREFIX = "linkapp.groupOutbox.v1:";
const keyFor = (groupId) =>
  groupId ? `${PREFIX}${encodeURIComponent(String(groupId))}` : null;

export async function getPendingGroupMessages(groupId) {
  const key = keyFor(groupId);
  if (!key) return [];
  const stored = await AsyncStorage.getItem(key);
  if (!stored) return [];
  const messages = JSON.parse(stored);
  if (!Array.isArray(messages)) throw new Error("Stored group outbox is invalid.");
  return messages;
}

export async function savePendingGroupMessages(groupId, messages) {
  const key = keyFor(groupId);
  if (!key) return;
  if (messages?.length) await AsyncStorage.setItem(key, JSON.stringify(messages));
  else await AsyncStorage.removeItem(key);
}
