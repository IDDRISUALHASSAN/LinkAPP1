import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import {
  AuthButton,
  AuthMessage,
  AuthScreen,
  OtpField,
  PasswordField,
  authStyles,
} from "../../../components/auth";
import { API_URL } from "../../../services/api";
import { normalizePhoneNumber } from "../../../services/phoneUtils";

export default function VerifyReset() {
  const router = useRouter();
  const { phoneNumber: paramPhone } = useLocalSearchParams();
  const phoneNumber = Array.isArray(paramPhone) ? paramPhone[0] : paramPhone || "";
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState("error");
  const [showPassword, setShowPassword] = useState(false);
  const navigationTimeout = useRef(null);

  useEffect(() => {
    return () => {
      if (navigationTimeout.current) clearTimeout(navigationTimeout.current);
    };
  }, []);

  const handleVerifyOTP = async () => {
    if (loading) return;

    const normalizedPhone = normalizePhoneNumber(phoneNumber);
    
    if (!otp || !newPassword || !phoneNumber) {
      setMessage("Enter the code, new password, and phone number.");
      setMessageTone("error");
      return;
    }
    
    if (!normalizedPhone) {
      setMessage("Invalid phone number format.");
      setMessageTone("error");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/verify-reset-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          PhoneNumber: normalizedPhone,
          otp,
          newPassword,
        }),
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        setMessage(data.message || "We could not reset your password.");
        setMessageTone("error");
        return;
      }

      setMessage(data.message || "Password reset successfully.");
      setMessageTone("success");
      navigationTimeout.current = setTimeout(() => {
        router.replace("/");
      }, 900);
    } catch (error) {
      console.error("Password reset failed:", error);
      setMessage("Network error. Please check your connection and try again.");
      setMessageTone("error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen title="Reset password" testID="verify-reset-screen">
      <View style={authStyles.form}>
        <View style={authStyles.context}>
          <Text style={authStyles.contextLabel}>Phone number</Text>
          <Text style={authStyles.contextValue}>{phoneNumber || "—"}</Text>
        </View>
        <AuthMessage message={message} tone={messageTone} />
        <OtpField
          label="Verification code"
          onChangeText={setOtp}
          onSubmitEditing={handleVerifyOTP}
          placeholder="Enter the reset code"
          returnKeyType="next"
          value={otp}
        />
        <PasswordField
          label="New password"
          onChangeText={setNewPassword}
          onToggleVisibility={() => setShowPassword((visible) => !visible)}
          placeholder="Enter your new password"
          textContentType="newPassword"
          value={newPassword}
          visible={showPassword}
        />
        <AuthButton
          busyLabel="Resetting…"
          label="Reset password"
          loading={loading}
          onPress={handleVerifyOTP}
          style={{ marginTop: 8 }}
        />
      </View>
    </AuthScreen>
  );
}
