import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Link, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Button,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { registerCurrentDeviceForPush } from "../../services/notifications";
import { notifyAuthStateChanged } from "../../services/api";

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

      setLoadingLogin(true);

      const respond = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ PhoneNumber, password }),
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
        await AsyncStorage.setItem("phoneNumber", PhoneNumber);

        const userId = data.userId || data.user?._id;
        if (userId) {
          await AsyncStorage.setItem("userId", String(userId));
        } else {
          await AsyncStorage.removeItem("userId");
        }
        notifyAuthStateChanged(userId ? String(userId) : null);

        registerCurrentDeviceForPush(API_URL, {
          userId,
          phoneNumber: PhoneNumber,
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
        <ActivityIndicator size="large" color="green" />
      ) : (
        <Animated.View
          entering={FadeInDown.duration(1000)}
          style={{ alignItems: "center" }}
        >
          <Text style={styles.header}>WELCOME TO LINKUP</Text>
          <View style={styles.container_2}>
            <Text style={styles.name}>Phone Number</Text>
            <TextInput
              placeholder="Enter your phone number (+233)"
              placeholderTextColor="#060615ff"
              value={PhoneNumber}
              onChangeText={setPhoneNumber}
              keyboardType="phone-pad"
              style={styles.NameInput}
            />

            <Text style={styles.name}>Password</Text>
            <TextInput
              placeholder="Enter your password"
              value={password}
              onChangeText={setPassword}
              style={styles.NameInput}
              secureTextEntry={!showPassword}
            />
            <Ionicons
              name={showPassword ? "eye-off" : "eye"}
              size={24}
              color="black"
              onPress={() => setShowPassword(!showPassword)}
              style={styles.eyeIcon}
            />

            {loadingLogin ? (
              <ActivityIndicator
                size="small"
                color="white"
                style={{ marginVertical: 10 }}
              />
            ) : (
              <Button title="Login" onPress={signIn} />
            )}

            <Text style={{ marginTop: 20 }}>
              <Link
                href="/signUp"
                style={{ color: "#2d1a1aff", fontWeight: "900" }}
              >
                Don’t have an account? Signup
              </Link>
            </Text>
            <Text style={styles.forgotpass}>
              Forgot Password?
              <Link
                href="/chat/forgotpassrest"
                style={{ color: "#ea1e4dff", fontWeight: "900" }}
              >
                Reset Here
              </Link>
            </Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  main: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "white",
  },
  container_2: {
    alignContent: "center",
    justifyContent: "center",
    alignItems: "center",
    height: 600,
    width: 350,
    backgroundColor: "#05a31dff",
    borderRadius: 8,
    padding: 20,
  },
  header: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 60,
  },
  name: {
    alignSelf: "flex-start",
    marginTop: 20,
    fontSize: 16,
    fontWeight: "500",
    color: "#060615ff",
    marginLeft: 50,
  },
  NameInput: {
    padding: 10,
    height: 40,
    width: 250,
    backgroundColor: "#c5ceddff",
    borderRadius: 10,
    color: "#060615ff",
    marginBottom: 10,
  },
  forgotpass: {
    marginTop: 40,
    color: "#1111e2ff",
  },
  eyeIcon: {
    position: "absolute",
    right: 60,
    top: 281,
  },
});
