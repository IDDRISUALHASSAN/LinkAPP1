import { Stack } from "expo-router";
import { drawerStackOptions } from "@/components/navigation/drawerStackOptions";

export default function HomeLayout() {
  return (
    <Stack
      initialRouteName="(main)"
      screenOptions={drawerStackOptions("(main)")}
    >
      <Stack.Screen name="(main)" options={{ title: "Dashboard" }} />
      <Stack.Screen name="chat" options={{ headerShown: false }} />
      <Stack.Screen name="groups" options={{ headerShown: false }} />
      <Stack.Screen name="user" options={{ title: "User" }} />
    </Stack>
  );
}
