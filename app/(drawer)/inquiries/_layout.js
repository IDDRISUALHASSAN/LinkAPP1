import { Stack } from "expo-router";
import { drawerStackOptions } from "@/components/navigation/drawerStackOptions";

export default function InquiriesLayout() {
  return (
    <Stack screenOptions={drawerStackOptions("index", true)}>
      <Stack.Screen name="index" options={{ title: "Inquiries" }} />
      <Stack.Screen name="[threadId]" options={{ headerShown: false }} />
      <Stack.Screen name="new" options={{ title: "New inquiry" }} />
    </Stack>
  );
}
