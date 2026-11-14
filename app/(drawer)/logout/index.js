import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import {
  AuthButton,
  AuthMessage,
  AuthScreen,
  authStyles,
} from "@/components/auth";
import { clearAuth } from "@/services/api";
import { resetUnread } from "@/services/unreadStore";
import { disconnectSocket } from "@/services/socket";
import { goBackOrFallback } from "@/utils/navigation";

export default function Logout() {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [error, setError] = useState("");

  const handleLogout = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    setError("");
    try {
      disconnectSocket();
      resetUnread();
      await clearAuth();
      router.replace("/(screens)");
    } catch (logoutError) {
      console.error("Logout failed:", logoutError);
      setError("Could not log out. Please try again.");
      setIsLoggingOut(false);
    }
  };

  return (
    <AuthScreen title="Log out?" testID="logout-screen">
      <View style={authStyles.logoutContent}>
        <Text style={authStyles.logoutCopy}>
          You will need to sign in again to access your account.
        </Text>
        <AuthMessage message={error} />
        <AuthButton
          busyLabel="Logging out…"
          label="Log out"
          loading={isLoggingOut}
          onPress={handleLogout}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: isLoggingOut }}
          disabled={isLoggingOut}
          onPress={() =>
            goBackOrFallback(router, "/(drawer)/(tabs)/home")
          }
          style={({ pressed }) => [
            authStyles.secondaryButton,
            pressed && !isLoggingOut && { backgroundColor: "#F0F3F1" },
            isLoggingOut && { opacity: 0.5 },
          ]}
        >
          <Text style={authStyles.secondaryButtonText}>Cancel</Text>
        </Pressable>
      </View>
    </AuthScreen>
  );
}
