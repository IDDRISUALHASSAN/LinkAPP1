import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  AuthButton,
  AuthField,
  AuthMessage,
  AuthScreen,
  authStyles,
} from "../../../components/auth";
import { API_URL } from "../../../services/api";
import { normalizePhoneNumber } from "../../../services/phoneUtils";

export default function ForgotPassword() {
  const router = useRouter();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState("error");
  const navigationTimeout = useRef(null);

  useEffect(() => {
    return () => {
      if (navigationTimeout.current) clearTimeout(navigationTimeout.current);
    };
  }, []);

  const handleResetPassword = async () => {
    if (loading) return;

    const rawPhone = phoneNumber.trim();
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    
    if (!rawPhone) {
      setMessage("Enter your phone number to continue.");
      setMessageTone("error");
      return;
    }
    
    if (!normalizedPhone) {
      setMessage("Invalid phone number format. Use international format (e.g., +233XXXXXXXXX).");
      setMessageTone("error");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/resetpassword`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ PhoneNumber: normalizedPhone }),
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        setMessage(data.message || "We could not send a reset code.");
        setMessageTone("error");
        return;
      }

      setMessage(data.message || "Reset code requested.");
      setMessageTone("success");
      navigationTimeout.current = setTimeout(() => {
        router.push({
          pathname: "/chat/verifyReset",
          params: { phoneNumber: normalizedPhone },
        });
      }, 900);
    } catch (error) {
      console.error("Password reset request failed:", error);
      setMessage("Network error. Please check your connection and try again.");
      setMessageTone("error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen title="Reset password" testID="forgot-password-screen">
      <View style={authStyles.form}>
        <AuthMessage message={message} tone={messageTone} />
        <AuthField
          autoCapitalize="none"
          autoComplete="tel"
          autoCorrect={false}
          keyboardType="phone-pad"
          label="Phone number"
          onChangeText={setPhoneNumber}
          placeholder="Example: +233 24 000 0000"
          textContentType="telephoneNumber"
          value={phoneNumber}
        />
        <AuthButton
          busyLabel="Sending…"
          label="Send reset code"
          loading={loading}
          onPress={handleResetPassword}
          style={{ marginTop: 8 }}
        />
      </View>
      <View style={authStyles.footer}>
        <Text style={authStyles.footerText}>Remembered your password? </Text>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.replace("/")}
        >
          <Text style={authStyles.footerLink}>Log in</Text>
        </Pressable>
      </View>
    </AuthScreen>
  );
}
