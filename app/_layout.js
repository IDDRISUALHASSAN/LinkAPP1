import { Stack } from "expo-router";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import IncomingMessageBanner from "../components/IncomingMessageBanner";
import usePushNotifications from "../hooks/usePushNotifications";
import useNotifications from "../hooks/useNotifications";
import {
  loadLocalSettings,
  subscribeLocalSettings,
} from "../stores/localSettingsStore";
import { muteStore } from "../stores/muteStore";

export default function RootLayout() {
  usePushNotifications();
  useNotifications();

  useEffect(() => {
    loadLocalSettings();
    const unsub = subscribeLocalSettings((s) => {
      muteStore.setMuted(!s.soundOnByDefault);
    });
    return unsub;
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(screens)" />
        <Stack.Screen name="(drawer)" />
      </Stack>
      <IncomingMessageBanner />
    </GestureHandlerRootView>
  );
}
