import { Stack } from "expo-router";
import { drawerStackOptions } from "@/components/navigation/drawerStackOptions";

export default function ProfileLayout() {
  return (
    <Stack screenOptions={drawerStackOptions("index", true)}>
      <Stack.Screen name="index" options={{ title: "My Profile" }} />
    </Stack>
  );
}
