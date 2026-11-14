import { Stack } from "expo-router";
import { drawerStackOptions } from "@/components/navigation/drawerStackOptions";

export default function SettingsLayout() {
  return (
    <Stack screenOptions={drawerStackOptions("index", true)}>
      <Stack.Screen name="index" options={{ title: "App Settings" }} />
    </Stack>
  );
}
