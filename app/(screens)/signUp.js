import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  AuthButton,
  AuthField,
  AuthMessage,
  AuthScreen,
  PasswordField,
  authStyles,
} from "../../components/auth";
import { API_URL } from "../../services/api";
import { normalizePhoneNumber } from "../../services/phoneUtils";

export default function Signup() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");

  const handleSignup = async () => {
    if (loading) return;

    const normalizedName = name.trim();
    const rawPhone = phoneNumber.trim();
    const normalizedPhone = normalizePhoneNumber(rawPhone);
    
    if (!normalizedName || !rawPhone || !password) {
      setMessage("Complete your name, phone number, and password.");
      return;
    }
    
    if (!normalizedPhone) {
      setMessage("Invalid phone number format. Use international format (e.g., +233XXXXXXXXX).");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: normalizedName,
          PhoneNumber: normalizedPhone,
          password,
        }),
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        setMessage(data.message || "We could not create your account.");
        return;
      }

      router.push({
        pathname: "/auth",
        params: { userId: data.userId, phoneNumber: normalizedPhone },
      });
    } catch (error) {
      console.error("Signup failed:", error);
      setMessage("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen title="Create account" testID="signup-screen">
      <View style={authStyles.form}>
        <AuthMessage message={message} />
        <AuthField
          autoCapitalize="words"
          autoComplete="name"
          label="Name"
          onChangeText={setName}
          placeholder="Full name"
          textContentType="name"
          value={name}
        />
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
        <PasswordField
          label="Password"
          onChangeText={setPassword}
          onToggleVisibility={() => setShowPassword((visible) => !visible)}
          placeholder="Create a password"
          textContentType="newPassword"
          value={password}
          visible={showPassword}
        />
        <AuthButton
          busyLabel="Creating account…"
          label="Create account"
          loading={loading}
          onPress={handleSignup}
          style={{ marginTop: 8 }}
        />
      </View>
      <View style={authStyles.footer}>
        <Text style={authStyles.footerText}>Already have an account? </Text>
        <Link href="/" asChild>
          <Pressable accessibilityRole="link">
            <Text style={authStyles.footerLink}>Log in</Text>
          </Pressable>
        </Link>
      </View>
    </AuthScreen>
  );
}
