import { Stack } from "expo-router";

export default function GroupsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="new" />
      <Stack.Screen name="select-members" />
      <Stack.Screen name="join" />
      <Stack.Screen name="[groupId]" />
    </Stack>
  );
}
