import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  AuthButton,
  AuthMessage,
  AuthScreen,
  OtpField,
  authStyles,
} from "../../components/auth";
import { API_URL } from "../../services/api";
import { normalizePhoneNumber } from "../../services/phoneUtils";

export default function Auth() {
  const router = useRouter();
  const { userId: paramUserId, phoneNumber: paramPhone } =
    useLocalSearchParams();

  const [userId, setUserId] = useState(paramUserId || "");
  const [phoneNumber, setPhoneNumber] = useState(paramPhone || "");
  const [isLoading, setIsLoading] = useState(true);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState("error");
  const redirectTimeout = useRef(null);

  useEffect(() => {
    let active = true;

    const loadData = async () => {
      try {
        if (paramUserId) {
          await AsyncStorage.setItem("userId", String(paramUserId));
          if (active) setUserId(String(paramUserId));
        } else {
          const storedId = await AsyncStorage.getItem("userId");
          if (storedId && active) setUserId(storedId);
        }

        if (paramPhone) {
          await AsyncStorage.setItem("phoneNumber", String(paramPhone));
          if (active) setPhoneNumber(String(paramPhone));
        } else {
          const storedPhone = await AsyncStorage.getItem("phoneNumber");
          if (storedPhone && active) setPhoneNumber(storedPhone);
        }
      } catch (error) {
        console.error("AsyncStorage error:", error);
        if (active) setMessage("We could not load your verification details.");
      } finally {
        if (active) setIsLoading(false);
      }
    };

    loadData();
    return () => {
      active = false;
      if (redirectTimeout.current) clearTimeout(redirectTimeout.current);
    };
  }, [paramUserId, paramPhone]);

  const confirm = async () => {
    if (loading || resending) return;
    if (!userId) {
      setMessage("User ID missing. Please sign up again.");
      setMessageTone("error");
      return;
    }
    if (!otp) {
      setMessage("Enter the six-digit verification code.");
      setMessageTone("error");
      return;
    }
    if (otp.length !== 6) {
      setMessage("The verification code must be six digits.");
      setMessageTone("error");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, otp }),
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        setMessage(data.message || "That verification code is not valid.");
        setMessageTone("error");
        return;
      }

      const authToken =
        data.token ||
        data.accessToken ||
        data.data?.token ||
        data.data?.accessToken ||
        data.user?.token;

      if (!authToken) {
        setMessage("Account verified. Please sign in to continue.");
        setMessageTone("success");
        redirectTimeout.current = setTimeout(() => router.replace("/"), 900);
        return;
      }

      await AsyncStorage.multiSet([
        ["token", String(authToken)],
        ["phoneNumber", normalizePhoneNumber(phoneNumber) || ""],
        ["userId", String(data.userId || data.user?._id || userId)],
      ]);
      router.replace("/home");
    } catch (error) {
      console.error("Verification failed:", error);
      setMessage("Network error. Please check your connection and try again.");
      setMessageTone("error");
    } finally {
      setLoading(false);
    }
  };

  const resendOtp = async () => {
    if (loading || resending) return;
    if (!phoneNumber) {
      setMessage("Phone number missing. Please sign up again.");
      setMessageTone("error");
      return;
    }

    const normalizedPhone = normalizePhoneNumber(phoneNumber);
    if (!normalizedPhone) {
      setMessage("Invalid phone number format.");
      setMessageTone("error");
      return;
    }

    setResending(true);
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/resend-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ PhoneNumber: normalizedPhone }),
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        setMessage(data.message || "We could not resend the code.");
        setMessageTone("error");
        return;
      }

      setMessage("A new verification code was requested.");
      setMessageTone("success");
    } catch (error) {
      console.error("Resend OTP error:", error);
      setMessage("Network error. Please try again.");
      setMessageTone("error");
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthScreen loading={isLoading} title="Verify account" testID="auth-screen">
      <View style={authStyles.form}>
        <View style={authStyles.context}>
          <Text style={authStyles.contextLabel}>Phone number</Text>
          <Text style={authStyles.contextValue}>{phoneNumber || "—"}</Text>
        </View>
        <AuthMessage message={message} tone={messageTone} />
        <OtpField
          accessibilityHint="Enter the six-digit verification code"
          label="Verification code"
          maxLength={6}
          onChangeText={(value) => {
            setOtp(value);
            if (messageTone === "error") setMessage("");
          }}
          onSubmitEditing={confirm}
          placeholder="Enter six-digit code"
          returnKeyType="done"
          value={otp}
        />
        <AuthButton
          busyLabel="Verifying…"
          label="Verify account"
          loading={loading}
          onPress={confirm}
          style={{ marginTop: 8 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: resending, disabled: loading || resending }}
          disabled={loading || resending}
          onPress={resendOtp}
          style={({ pressed }) => [
            authStyles.secondaryButton,
            { borderColor: "transparent", marginTop: 4 },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Text style={authStyles.footerLink}>
            {resending ? "Resending…" : "Resend code"}
          </Text>
        </Pressable>
      </View>
    </AuthScreen>
  );
}
