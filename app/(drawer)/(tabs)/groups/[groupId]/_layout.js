import { Stack } from "expo-router";

export default function GroupDetailLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="info" />
      <Stack.Screen name="edit" />
      <Stack.Screen name="members" />
      <Stack.Screen name="admins" />
      <Stack.Screen name="permissions" />
      <Stack.Screen name="invitations" />
      <Stack.Screen name="requests" />
      <Stack.Screen name="media" />
    </Stack>
  );
}
