import { Stack } from "expo-router";
import { drawerStackOptions } from "@/components/navigation/drawerStackOptions";

export default function ContactsLayout() {
  return (
    <Stack screenOptions={drawerStackOptions("index", true)}>
      <Stack.Screen name="index" options={{ title: "Your Contacts" }} />
      <Stack.Screen name="chat" options={{ headerShown: false }} />
      <Stack.Screen name="user" options={{ title: "User" }} />
    </Stack>
  );
}
