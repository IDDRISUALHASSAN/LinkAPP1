import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "linkapp.groupCreationDraft.v1";

export async function getGroupCreationDraft() {
  try {
    const value = await AsyncStorage.getItem(KEY);
    return value ? JSON.parse(value) : { name: "", description: "", memberIds: [] };
  } catch {
    return { name: "", description: "", memberIds: [] };
  }
}

export async function saveGroupCreationDraft(patch) {
  const current = await getGroupCreationDraft();
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...current, ...patch }));
}

export async function clearGroupCreationDraft() {
  await AsyncStorage.removeItem(KEY);
}
