import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Link, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { registerCurrentDeviceForPush } from "../../services/notifications";
import { notifyAuthStateChanged } from "../../services/api";
import { normalizePhoneNumber } from "../../services/phoneUtils";

export default function Home() {
  const API_URL = Constants.expoConfig.extra.API_URL;
  const router = useRouter();

  const [isloading, setIsloading] = useState(true);
  const [PhoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const checkSession = async () => {
      const token = await AsyncStorage.getItem("token");
      if (token) {
        router.replace("/home");
      }
      setIsloading(false);
    };
    checkSession();
  }, [router]);

  const signIn = async () => {
    try {
      if (!PhoneNumber || !password) {
        Alert.alert("Missing Info", "Please fill in all fields");
        return;
      }

      const normalizedPhone = normalizePhoneNumber(PhoneNumber);
      if (!normalizedPhone) {
        Alert.alert("Invalid Phone Number", "Please enter a valid phone number (e.g., +233XXXXXXXXX).");
        return;
      }

      setLoadingLogin(true);

      const respond = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ PhoneNumber: normalizedPhone, password }),
      });

      const data = await respond.json();

      if (!data.success) {
        Alert.alert("Login Failed", data.message || "Invalid credentials");
      } else {
        const authToken =
          data.token ||
          data.accessToken ||
          data.data?.token ||
          data.data?.accessToken ||
          data.user?.token;
        if (!authToken) {
          Alert.alert(
            "Login incomplete",
            "The server reported success but did not return an authentication token. Please try again or contact support.",
          );
          return;
        }

        Alert.alert("Success", "Login successful ");

        await AsyncStorage.setItem("token", String(authToken));
        await AsyncStorage.setItem("phoneNumber", normalizedPhone);

        const userId = data.userId || data.user?._id;
        if (userId) {
          await AsyncStorage.setItem("userId", String(userId));
        } else {
          await AsyncStorage.removeItem("userId");
        }
        notifyAuthStateChanged(userId ? String(userId) : null);

        registerCurrentDeviceForPush(API_URL, {
          userId,
          phoneNumber: normalizedPhone,
        }).catch((error) => {
          console.warn("Push notification registration failed:", error.message);
        });

        // clear inputs
        setPhoneNumber("");
        setPassword("");

        router.replace("/home");
      }
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Something went wrong, please try again");
    } finally {
      setLoadingLogin(false);
    }
  };

  return (
    <View style={styles.main}>
      {isloading ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Animated.View
              entering={FadeInDown.duration(800)}
              style={styles.content}
            >
              <View style={styles.headerBlock}>
                <Text style={styles.brand}>LinkUp</Text>
                <Text style={styles.header}>Welcome back</Text>
                <Text style={styles.subtitle}>
                  Sign in to continue to your account
                </Text>
              </View>

              <View style={styles.card}>
                <View style={styles.field}>
                  <Text style={styles.label}>Phone Number</Text>
                  <TextInput
                    placeholder="Enter your phone number (+233)"
                    placeholderTextColor="#9CA3AF"
                    value={PhoneNumber}
                    onChangeText={setPhoneNumber}
                    keyboardType="phone-pad"
                    style={styles.input}
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Password</Text>
                  <View style={styles.passwordContainer}>
                    <TextInput
                      placeholder="Enter your password"
                      placeholderTextColor="#9CA3AF"
                      value={password}
                      onChangeText={setPassword}
                      style={styles.passwordInput}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      style={styles.eyeButton}
                      accessibilityRole="button"
                      accessibilityLabel={
                        showPassword ? "Hide password" : "Show password"
                      }
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons
                        name={showPassword ? "eye-off-outline" : "eye-outline"}
                        size={22}
                        color="#6B7280"
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => router.push("/chat/forgotpassrest")}
                  style={styles.forgotLinkWrap}
                  accessibilityRole="link"
                >
                  <Text style={styles.forgotLink}>Forgot password?</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.loginButton,
                    loadingLogin && styles.loginButtonDisabled,
                  ]}
                  onPress={signIn}
                  disabled={loadingLogin}
                  activeOpacity={0.85}
                >
                  {loadingLogin ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.loginButtonText}>Sign In</Text>
                  )}
                </TouchableOpacity>
              </View>

              <View style={styles.footer}>
                <Text style={styles.footerText}>Don’t have an account? </Text>
                <Link href="/signUp" asChild>
                  <TouchableOpacity accessibilityRole="link">
                    <Text style={styles.footerLink}>Sign up</Text>
                  </TouchableOpacity>
                </Link>
              </View>
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  main: {
    flex: 1,
    backgroundColor: "#F3F4F6",
  },
  flex: {
    flex: 1,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  content: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  headerBlock: {
    alignItems: "center",
    marginBottom: 28,
  },
  brand: {
    fontSize: 28,
    fontWeight: "700",
    color: "#2563EB",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  header: {
    fontSize: 24,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 15,
    color: "#6B7280",
    textAlign: "center",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  field: {
    marginBottom: 18,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 8,
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#111827",
    backgroundColor: "#F9FAFB",
  },
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
    paddingHorizontal: 14,
  },
  passwordInput: {
    flex: 1,
    fontSize: 16,
    color: "#111827",
    height: "100%",
  },
  eyeButton: {
    paddingLeft: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  forgotLinkWrap: {
    alignSelf: "flex-end",
    marginBottom: 20,
  },
  forgotLink: {
    fontSize: 14,
    fontWeight: "600",
    color: "#2563EB",
  },
  loginButton: {
    height: 50,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 24,
  },
  footerText: {
    fontSize: 15,
    color: "#6B7280",
  },
  footerLink: {
    fontSize: 15,
    fontWeight: "600",
    color: "#2563EB",
  },
});
