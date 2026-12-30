import AsyncStorage from "@react-native-async-storage/async-storage";

const PREFIX = "linkapp.groupDraft.v1:";
const keyFor = (groupId) =>
  groupId ? `${PREFIX}${encodeURIComponent(String(groupId))}` : null;

export async function getGroupDraft(groupId) {
  const key = keyFor(groupId);
  if (!key) return "";
  try {
    return (await AsyncStorage.getItem(key)) || "";
  } catch (error) {
    console.warn("Could not load group draft:", error?.message || error);
    return "";
  }
}

export async function saveGroupDraft(groupId, text) {
  const key = keyFor(groupId);
  if (!key) return;
  try {
    if (String(text || "").trim()) await AsyncStorage.setItem(key, String(text));
    else await AsyncStorage.removeItem(key);
  } catch (error) {
    console.warn("Could not save group draft:", error?.message || error);
  }
}

export async function clearGroupDraft(groupId) {
  const key = keyFor(groupId);
  if (!key) return;
  try {
    await AsyncStorage.removeItem(key);
  } catch (error) {
    console.warn("Could not clear group draft:", error?.message || error);
  }
}
