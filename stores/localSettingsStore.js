import AsyncStorage from "@react-native-async-storage/async-storage";

const LOCAL_SETTINGS_KEY = "app_local_settings";

export const defaultLocalSettings = {
  theme: "system",
  autoplay: true,
  soundOnByDefault: true,
  dataSaver: false,
};

let cached = { ...defaultLocalSettings };
const listeners = new Set();

export async function loadLocalSettings() {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_SETTINGS_KEY);
    if (raw) {
      cached = { ...defaultLocalSettings, ...JSON.parse(raw) };
    }
  } catch {}
  listeners.forEach((l) => l(cached));
  return cached;
}

export function getLocalSettings() {
  return cached;
}

export function subscribeLocalSettings(listener) {
  listeners.add(listener);
  listener(cached);
  return () => listeners.delete(listener);
}

export async function setLocalSetting(key, value) {
  cached = { ...cached, [key]: value };
  listeners.forEach((l) => l(cached));
  try {
    await AsyncStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(cached));
  } catch {}
  return cached;
}

export function useLocalSettingsState() {
  // lightweight hook alternative consumers can import subscribe/get
  return { get: getLocalSettings, subscribe: subscribeLocalSettings, set: setLocalSetting, load: loadLocalSettings };
}
